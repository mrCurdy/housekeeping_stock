import { Router } from 'express';
import {
  type DoneInput,
  dayProgress,
  doneSchema,
  type MemberLookInput,
  type MyDayTask,
  type TaskNoteInput,
  taskNoteSchema,
  memberLookSchema,
  dayScore,
  formatDate,
  guideMark,
  monthScore,
  teamLevels,
  todayLocal,
} from '@app/shared';
import { allow } from '../auth/middleware';
import type { AppContext } from '../context';
import { HttpError } from '../lib/errors';
import { found, param } from '../lib/params';
import { validateBody } from '../middleware/validate';

/**
 * A member's own day. No `allow(perm)`: the guard is the member session itself (`req.memberId`,
 * set only for a personal-PIN login), so the shared housekeeper, QR, reception and admin get 403.
 * A member only ever sees and changes their own tasks of today. A cleaning task carries its `room`
 * (number, notes, last cleaning); POST /tasks/:id/note adds a note to it once done. A task whose
 * template links an existing guide topic carries `guide` (its read state, see `guideMark`);
 * `/guide-reads` needs the member session and the `guides` permission.
 */
export function meRouter({ db }: AppContext) {
  const r = Router();

  r.use((req, _res, next) => {
    if (!req.memberId) return next(HttpError.forbidden('Members only'));
    next();
  });

  const dayFor = async (memberId: string) => {
    const member = found(await db.team.member(memberId), 'Member');
    const date = formatDate(todayLocal());
    const tasks: MyDayTask[] = await db.team.memberDayTasks(date, memberId, member.look?.lang);
    for (const task of tasks) {
      if (task.kind !== 'cleaning' || !task.roomId) continue;
      const own = task.doneAt ? { date, at: task.doneAt } : undefined;
      const room = await db.rooms.taskRoom(task.roomId, own);
      if (room) task.room = room;
    }
    if (tasks.length) {
      const [links, reads, revisions] = await Promise.all([
        db.team.templateLinks(),
        db.guides.reads(memberId),
        db.guides.revisions(),
      ]);
      for (const task of tasks) {
        const topicId = task.templateId && links[task.templateId];
        const revisedAt = topicId && revisions[topicId];
        if (topicId && revisedAt)
          task.guide = { topicId, mark: guideMark(revisedAt, reads[topicId]) };
      }
    }
    // The month read has only done tasks; today needs all of them (no-hours base, see `dayScore`).
    const team = await db.team.memberMonth(memberId, date.slice(0, 7));
    team.days[date] = tasks;
    const levels = teamLevels(await db.settings.read());
    return {
      member: { id: member.id, name: member.name, ...(member.salute && { salute: member.salute }) },
      date,
      tasks,
      progress: dayProgress(tasks),
      today: dayScore(team, memberId, date, levels),
      month: monthScore(team, memberId, date),
      levels,
    };
  };

  r.get('/day', async (req, res) => {
    res.json(await dayFor(req.memberId!));
  });

  r.get('/guide-reads', allow('guides'), async (req, res) => {
    res.json(await db.guides.reads(req.memberId!));
  });

  /** Marks a guide topic read now → `{ topicId, readAt }`. */
  r.put('/guide-reads/:topicId', allow('guides'), async (req, res) => {
    const read = found(await db.guides.setRead(req.memberId!, param(req, 'topicId')), 'Topic');
    res.json(read);
  });

  /** The member's own app colours (merged; defaults aren't stored) → the stored look (`{}` = defaults). */
  r.put('/look', validateBody(memberLookSchema), async (req, res) => {
    const look = req.body as MemberLookInput;
    const member = found(await db.team.patchMember(req.memberId!, { look }), 'Member');
    res.json(member.look ?? {});
  });

  r.put('/tasks/:id/done', validateBody(doneSchema), async (req, res) => {
    const memberId = req.memberId!;
    const id = param(req, 'id');
    const { done } = req.body as DoneInput;
    const day = await dayFor(memberId);
    found(day.tasks.find((t) => t.id === id) ?? null, 'Task');
    if ((await db.team.setDone(day.date, id, done)) === 'noRoom')
      throw HttpError.conflict('Room not chosen yet');
    res.json(await dayFor(memberId));
  });

  /** A note on the room of the member's own done cleaning task of today → the new room note. */
  r.post('/tasks/:id/note', validateBody(taskNoteSchema), async (req, res) => {
    const id = param(req, 'id');
    const { text } = req.body as TaskNoteInput;
    const day = await dayFor(req.memberId!);
    const task = found(day.tasks.find((t) => t.id === id) ?? null, 'Task');
    if (task.kind !== 'cleaning') throw HttpError.badRequest('Not a cleaning task');
    if (!task.doneAt) throw HttpError.conflict('The task is not done');
    const room = found(task.room ?? null, 'Room');
    const by = day.member.name;
    const notes = found(await db.rooms.addNote(room.id, day.date, { by, text }), 'Room');
    res.status(201).json(notes.find((n) => n.date === day.date && n.by === by && n.text === text));
  });

  return r;
}
