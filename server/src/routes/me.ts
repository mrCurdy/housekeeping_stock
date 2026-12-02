import { Router } from 'express';
import {
  type DoneInput,
  dayProgress,
  doneSchema,
  type MemberLookInput,
  memberLookSchema,
  dayScore,
  formatDate,
  monthScore,
  teamLevels,
  todayLocal,
} from '@app/shared';
import type { AppContext } from '../context';
import { HttpError } from '../lib/errors';
import { found, param } from '../lib/params';
import { validateBody } from '../middleware/validate';

/**
 * A member's own day. No `allow(perm)`: the guard is the member session itself (`req.memberId`,
 * set only for a personal-PIN login), so the shared housekeeper, QR, reception and admin get 403.
 * A member only ever sees and changes their own tasks of today.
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
    const tasks = await db.team.memberDayTasks(date, memberId);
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
    await db.team.setDone(day.date, id, done);
    res.json(await dayFor(memberId));
  });

  return r;
}
