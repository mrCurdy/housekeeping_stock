import { randomUUID } from 'node:crypto';
import {
  emptyTeam,
  planFor,
  planFromDay,
  type TaskTemplate,
  type TeamDayTask,
  type TeamMember,
} from '@app/shared';
import type { TeamRepo } from '../types';
import {
  type Ctx,
  createRows,
  DAY_TASK_ORDER,
  type TeamDayTaskRow,
  type TeamMemberRow,
  type TeamTemplateRow,
  lookJson,
  saluteJson,
  toDayTask,
  toTeamMember,
  toTemplate,
} from './rows';

/** Team members, the task library, day tasks and the schedule. */
export function createTeam(ctx: Ctx): TeamRepo {
  const { all, get, run, write, today } = ctx;
  const { reorderRows, insertDayTask, insertTemplate, insertMember, readPlans, writePlan } =
    createRows(ctx);

  const nextPos = (table: 'team_members' | 'team_templates') =>
    get<{ n: number }>(`SELECT COALESCE(MAX(pos) + 1, 0) AS n FROM ${table}`)!.n;
  const readMember = (id: string) => {
    const row = get<TeamMemberRow>('SELECT * FROM team_members WHERE id = ?', id);
    return row ? toTeamMember(row) : null;
  };
  const readTemplate = (id: string) => {
    const row = get<TeamTemplateRow>('SELECT * FROM team_templates WHERE id = ?', id);
    return row ? toTemplate(row) : null;
  };
  const hasRoom = (id: string) => !!get('SELECT 1 FROM rooms WHERE id = ?', id);
  const readTemplates = () =>
    all<TeamTemplateRow>('SELECT * FROM team_templates ORDER BY pos').map(toTemplate);
  const readDayTask = (date: string, id: string) => {
    const row = get<TeamDayTaskRow>(
      'SELECT * FROM team_day_tasks WHERE date = ? AND id = ?',
      date,
      id,
    );
    return row ? toDayTask(row) : null;
  };

  /**
   * Puts task `id` (already stored on `date`) at `index` of its owner's list (the member's, or the
   * pool when `memberId` is missing; default: last) and renumbers `pos` of the whole day.
   */
  const place = (date: string, id: string, memberId: string | undefined, index?: number) => {
    const day = all<TeamDayTaskRow>(
      `SELECT * FROM team_day_tasks WHERE date = ? ${DAY_TASK_ORDER}`,
      date,
    ).filter((r) => r.id !== id);
    const owner = day.filter((r) => (r.member_id ?? undefined) === memberId);
    const before = index !== undefined ? owner[index] : undefined;
    const at = before ? day.indexOf(before) : day.length;
    const ids = day.map((r) => r.id);
    ids.splice(at, 0, id);
    ids.forEach((taskId, pos) =>
      run('UPDATE team_day_tasks SET pos = ? WHERE date = ? AND id = ?', pos, date, taskId),
    );
  };

  const readDay = (date: string) =>
    all<TeamDayTaskRow>(`SELECT * FROM team_day_tasks WHERE date = ? ${DAY_TASK_ORDER}`, date).map(
      toDayTask,
    );
  const isFilled = (date: string) => !!get('SELECT 1 FROM team_days_filled WHERE date = ?', date);
  const markFilled = (date: string) =>
    run('INSERT OR IGNORE INTO team_days_filled (date) VALUES (?)', date);

  /**
   * After an admin edit of `date`: the day counts as filled (never refilled) and, with `savePlan`
   * on today or later, its task list becomes the plan version from `date` (later versions stay).
   */
  const edited = (date: string, savePlan: boolean) => {
    markFilled(date);
    if (savePlan && date >= today()) writePlan(date, planFromDay(readDay(date)));
  };

  /** `count` copies of a template, placed one after another from `index`; undefined = no template. */
  const copyTemplate = (
    date: string,
    templateId: string,
    count: number,
    memberId: string | undefined,
    index: number | undefined,
  ) => {
    const template = readTemplate(templateId);
    if (!template) return undefined;
    const { id: _id, ...fields } = template;
    return Array.from({ length: count }, (_, i) => {
      const task: TeamDayTask = {
        id: randomUUID(),
        templateId,
        ...fields,
        ...(memberId && { memberId }),
      };
      insertDayTask(date, task, 0);
      place(date, task.id, memberId, index === undefined ? undefined : index + i);
      return task;
    });
  };

  return {
    async member(id) {
      return readMember(id);
    },

    async addMember(name) {
      return write(() => {
        const member: TeamMember = { id: randomUUID(), name };
        insertMember(member, nextPos('team_members'));
        return member;
      });
    },

    async patchMember(id, { name, archived, salute, look }) {
      return write(() => {
        const old = readMember(id);
        if (!old) return null;
        run(
          'UPDATE team_members SET name = ?, archived = ?, salute = ?, look = ? WHERE id = ?',
          name ?? old.name,
          (archived ?? !!old.archived) ? 1 : 0,
          saluteJson(salute ?? old.salute),
          lookJson(look ? { ...old.look, ...look } : old.look),
          id,
        );
        return readMember(id);
      });
    },

    async removeMember(id) {
      return write(() => {
        if (!readMember(id)) return false;
        if (get('SELECT 1 FROM team_day_tasks WHERE member_id = ? LIMIT 1', id)) return 'notEmpty';
        run('DELETE FROM team_members WHERE id = ?', id);
        run('DELETE FROM team_schedule WHERE member_id = ?', id);
        return true;
      });
    },

    async orderMembers(ids) {
      return write(() =>
        reorderRows(
          'team_members',
          all<TeamMemberRow>('SELECT * FROM team_members ORDER BY pos').map(toTeamMember),
          ids,
        ),
      );
    },

    async addTemplate({ special, single, ...fields }) {
      return write(() => {
        const template: TaskTemplate = {
          id: randomUUID(),
          ...fields,
          ...(special && { special: true as const }),
          ...(single && { single: true as const }),
        };
        insertTemplate(template, nextPos('team_templates'));
        return template;
      });
    },

    async patchTemplate(id, patch) {
      return write(() => {
        const old = readTemplate(id);
        if (!old) return null;
        const next = { ...old, ...patch };
        run(
          `UPDATE team_templates SET title = ?, description = ?, minutes = ?, points = ?,
           special = ?, single = ? WHERE id = ?`,
          next.title,
          next.description,
          next.minutes,
          next.points,
          next.special ? 1 : 0,
          next.single || old.kind === 'cleaning' ? 1 : 0,
          id,
        );
        return readTemplate(id);
      });
    },

    async removeTemplate(id) {
      return write(() => {
        if (readTemplate(id)?.kind === 'cleaning') return 'builtIn';
        return run('DELETE FROM team_templates WHERE id = ?', id).changes > 0;
      });
    },

    async orderTemplates(ids) {
      return write(() => reorderRows('team_templates', readTemplates(), ids));
    },

    async addDayTask(date, templateId, memberId, index) {
      return write(() => {
        const task = copyTemplate(date, templateId, 1, memberId, index)?.[0];
        if (task) edited(date, true);
        return task;
      });
    },

    async addDayTasks(date, templateId, count, memberId, index) {
      return write(() => {
        const tasks = copyTemplate(date, templateId, count, memberId, index);
        if (tasks) edited(date, true);
        return tasks;
      });
    },

    async openDay(date) {
      const tasks = readDay(date);
      if (date < today() || isFilled(date)) return tasks;
      if (tasks.length > 0) {
        write(() => markFilled(date));
        return tasks;
      }
      const ids = planFor(readPlans(), date).filter((id) => readTemplate(id));
      if (ids.length === 0) return tasks;
      return write(() => {
        for (const id of ids) copyTemplate(date, id, 1, undefined, undefined);
        markFilled(date);
        return readDay(date);
      });
    },

    async moveDayTask(date, id, memberId, index) {
      return write(() => {
        const old = readDayTask(date, id);
        if (!old) return null;
        run(
          'UPDATE team_day_tasks SET member_id = ? WHERE date = ? AND id = ?',
          memberId,
          date,
          id,
        );
        place(date, id, memberId ?? undefined, index);
        // a reorder within one list changes the plan's order; assigning doesn't change the plan
        edited(date, (old.memberId ?? null) === memberId);
        return readDayTask(date, id);
      });
    },

    async setDone(date, id, done) {
      return write(() => {
        const task = readDayTask(date, id);
        if (!task) return null;
        const doneAt = done ? new Date().toISOString() : null;
        if (task.kind === 'cleaning') {
          if (!!task.doneAt === done) return task;
          if (done) {
            if (!task.roomId || !hasRoom(task.roomId)) return 'noRoom';
            const by = (task.memberId && readMember(task.memberId)?.name) || 'Admin';
            run(
              'INSERT INTO cleanings (room_id, date, by, at) VALUES (?, ?, ?, ?)',
              task.roomId,
              date,
              by,
              doneAt,
            );
          } else if (task.roomId) {
            // only the cleaning this task recorded
            run(
              `DELETE FROM cleanings WHERE rowid =
               (SELECT rowid FROM cleanings WHERE room_id = ? AND date = ? AND at = ? LIMIT 1)`,
              task.roomId,
              date,
              task.doneAt,
            );
          }
        }
        run('UPDATE team_day_tasks SET done_at = ? WHERE date = ? AND id = ?', doneAt, date, id);
        return readDayTask(date, id);
      });
    },

    async setDayTaskRoom(date, id, roomId) {
      return write(() => {
        const task = readDayTask(date, id);
        if (!task) return null;
        if (task.kind !== 'cleaning') return 'notCleaning';
        if (task.doneAt) return 'done';
        if (roomId !== null) {
          if (!hasRoom(roomId)) return 'noRoom';
          if (
            get(
              `SELECT 1 FROM team_day_tasks WHERE date = ? AND kind = 'cleaning' AND room_id = ?
               AND id != ?`,
              date,
              roomId,
              id,
            )
          )
            return 'duplicate';
        }
        run('UPDATE team_day_tasks SET room_id = ? WHERE date = ? AND id = ?', roomId, date, id);
        return readDayTask(date, id);
      });
    },

    async removeDayTask(date, id) {
      return write(() => {
        if (run('DELETE FROM team_day_tasks WHERE date = ? AND id = ?', date, id).changes === 0)
          return false;
        edited(date, true);
        return true;
      });
    },

    async setHours(memberId, date, hours) {
      write(() => {
        if (hours > 0)
          run(
            `INSERT INTO team_schedule (member_id, date, hours) VALUES (?, ?, ?)
             ON CONFLICT (member_id, date) DO UPDATE SET hours = excluded.hours`,
            memberId,
            date,
            hours,
          );
        else run('DELETE FROM team_schedule WHERE member_id = ? AND date = ?', memberId, date);
      });
    },

    async memberDayTasks(date, memberId) {
      return all<TeamDayTaskRow>(
        `SELECT * FROM team_day_tasks WHERE date = ? AND member_id = ? ${DAY_TASK_ORDER}`,
        date,
        memberId,
      ).map(toDayTask);
    },

    async memberMonth(memberId, month) {
      const [from, to] = [`${month}-01`, `${month}-31`];
      const team = emptyTeam();
      for (const r of all<TeamDayTaskRow>(
        `SELECT * FROM team_day_tasks WHERE member_id = ? AND date BETWEEN ? AND ?
         AND done_at IS NOT NULL ${DAY_TASK_ORDER}`,
        memberId,
        from,
        to,
      ))
        (team.days[r.date] ??= []).push(toDayTask(r));
      for (const r of all<{ date: string; hours: number }>(
        'SELECT date, hours FROM team_schedule WHERE member_id = ? AND date BETWEEN ? AND ?',
        memberId,
        from,
        to,
      ))
        (team.schedule[memberId] ??= {})[r.date] = r.hours;
      return team;
    },
  };
}
