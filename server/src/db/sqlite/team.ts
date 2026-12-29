import { randomUUID } from 'node:crypto';
import {
  createdTitles,
  emptyTeam,
  localizeTask,
  retitleTemplate,
  scalePoints,
  type DayTemplate,
  type TaskTemplate,
  type TeamDayTask,
  toDayTemplateTask,
  type TeamMember,
} from '@app/shared';
import type { TeamRepo } from '../types';
import {
  type Ctx,
  createRows,
  DAY_TASK_ORDER,
  type TeamDayTaskRow,
  type TeamDayTemplateRow,
  type TeamMemberRow,
  type TeamTemplateRow,
  lookJson,
  namesJson,
  saluteJson,
  toDayTask,
  toDayTemplate,
  toTeamMember,
  toTemplate,
} from './rows';

/** Team members, the task library, day tasks and the schedule. */
export function createTeam(ctx: Ctx): TeamRepo {
  const { all, get, run, write } = ctx;
  const { reorderRows, insertDayTask, insertDayTemplate, insertTemplate, insertMember } =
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
  const readDay = (date: string) =>
    all<TeamDayTaskRow>(`SELECT * FROM team_day_tasks WHERE date = ? ${DAY_TASK_ORDER}`, date).map(
      toDayTask,
    );
  /** Replaces `date`'s open tasks (done ones stay) with pool copies of `tasks`; the whole day. */
  const replaceOpen = (date: string, tasks: Omit<TeamDayTask, 'id'>[]) => {
    run('DELETE FROM team_day_tasks WHERE date = ? AND done_at IS NULL', date);
    const kept = get<{ n: number }>(
      'SELECT COALESCE(MAX(pos) + 1, 0) AS n FROM team_day_tasks WHERE date = ?',
      date,
    )!.n;
    tasks.forEach((t, i) => {
      const { memberId: _m, doneAt: _d, roomId: _r, ...fields } = t;
      insertDayTask(date, { ...fields, id: randomUUID() }, kept + i);
    });
    return readDay(date);
  };
  const readDayTemplate = (id: string) => {
    const row = get<TeamDayTemplateRow>('SELECT * FROM team_day_templates WHERE id = ?', id);
    return row ? toDayTemplate(row) : null;
  };
  /** Another template already has this name (case-insensitive). */
  const nameTaken = (name: string, except?: string) =>
    all<{ id: string; name: string }>('SELECT id, name FROM team_day_templates').some(
      (r) => r.id !== except && r.name.toLowerCase() === name.toLowerCase(),
    );
  const markDay = (date: string, id: string) =>
    run(
      `INSERT INTO team_day_template_of (date, template_id) VALUES (?, ?)
       ON CONFLICT (date) DO UPDATE SET template_id = excluded.template_id`,
      date,
      id,
    );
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
    const {
      id: _id,
      color: _color,
      titles: _t,
      descriptions: _d,
      everyDays: _e,
      ...fields
    } = template;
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

    async patchMember(id, { name, archived, salute, look, color }) {
      return write(() => {
        const old = readMember(id);
        if (!old) return null;
        run(
          `UPDATE team_members SET name = ?, archived = ?, salute = ?, look = ?, color = ?
           WHERE id = ?`,
          name ?? old.name,
          (archived ?? !!old.archived) ? 1 : 0,
          saluteJson(salute ?? old.salute),
          lookJson(look ? { ...old.look, ...look } : old.look),
          color === undefined ? (old.color ?? null) : color,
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
        run('DELETE FROM guide_reads WHERE member_id = ?', id);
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

    async addTemplate({ special, single, color, lang, ...fields }) {
      return write(() => {
        const template: TaskTemplate = {
          id: randomUUID(),
          ...fields,
          ...createdTitles(fields.title, fields.description, lang),
          ...(color && { color }),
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
        const { title, description, lang, ...rest } = patch;
        const { everyDays, ...other } = rest;
        const next = { ...retitleTemplate(old, { title, description }, lang), ...other };
        const every = everyDays === undefined ? old.everyDays : everyDays;
        run(
          `UPDATE team_templates SET title = ?, description = ?, minutes = ?, points = ?,
           special = ?, single = ?, color = ?, titles = ?, descriptions = ?, every_days = ?,
           guide_topic_id = ? WHERE id = ?`,
          next.title,
          next.description,
          next.minutes,
          next.points,
          next.special ? 1 : 0,
          next.single || old.kind === 'cleaning' ? 1 : 0,
          next.color ?? null,
          namesJson(next.titles),
          namesJson(next.descriptions),
          every ?? null,
          next.guideTopicId ?? null,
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

    async templateLinks() {
      return Object.fromEntries(
        all<{ id: string; guide_topic_id: string }>(
          'SELECT id, guide_topic_id FROM team_templates WHERE guide_topic_id IS NOT NULL',
        ).map((r) => [r.id, r.guide_topic_id]),
      );
    },

    async orderTemplates(ids) {
      return write(() => reorderRows('team_templates', readTemplates(), ids));
    },

    async addDayTask(date, templateId, memberId, index) {
      return write(() => {
        const task = copyTemplate(date, templateId, 1, memberId, index)?.[0];
        return task;
      });
    },

    async addDayTasks(date, templateId, count, memberId, index) {
      return write(() => {
        const tasks = copyTemplate(date, templateId, count, memberId, index);
        return tasks;
      });
    },

    async copyDayToNext(date, next) {
      return write(() => replaceOpen(next, readDay(date)));
    },

    async saveDayTemplate(name, date) {
      return write(() => {
        if (nameTaken(name)) return 'nameTaken' as const;
        const template: DayTemplate = {
          id: randomUUID(),
          name,
          tasks: readDay(date).map(toDayTemplateTask),
        };
        const pos = get<{ n: number }>(
          'SELECT COALESCE(MAX(pos) + 1, 0) AS n FROM team_day_templates',
        )!.n;
        insertDayTemplate(template, pos);
        markDay(date, template.id);
        return template;
      });
    },

    async patchDayTemplate(id, { name, fromDate }) {
      return write(() => {
        if (!readDayTemplate(id)) return null;
        if (name !== undefined) {
          if (nameTaken(name, id)) return 'nameTaken' as const;
          run('UPDATE team_day_templates SET name = ? WHERE id = ?', name, id);
        }
        if (fromDate !== undefined)
          run(
            'UPDATE team_day_templates SET tasks = ? WHERE id = ?',
            JSON.stringify(readDay(fromDate).map(toDayTemplateTask)),
            id,
          );
        return readDayTemplate(id);
      });
    },

    async removeDayTemplate(id) {
      return write(() => {
        if (run('DELETE FROM team_day_templates WHERE id = ?', id).changes === 0) return false;
        run('DELETE FROM team_day_template_of WHERE template_id = ?', id);
        return true;
      });
    },

    async applyDayTemplate(date, id) {
      return write(() => {
        const template = readDayTemplate(id);
        if (!template) return null;
        const tasks = replaceOpen(date, template.tasks);
        markDay(date, id);
        return tasks;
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

    async setDayTaskMinutes(date, ids, minutes) {
      return write(() => {
        const rows = ids.map((id) => readDayTask(date, id));
        if (rows.some((t) => !t)) return undefined;
        return (rows as TeamDayTask[]).map((t) => {
          run(
            'UPDATE team_day_tasks SET minutes = ?, points = ? WHERE date = ? AND id = ?',
            minutes,
            scalePoints(t.points, t.minutes, minutes),
            date,
            t.id,
          );
          return readDayTask(date, t.id)!;
        });
      });
    },

    async removeDayTask(date, id) {
      return write(() => {
        if (run('DELETE FROM team_day_tasks WHERE date = ? AND id = ?', date, id).changes === 0)
          return false;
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

    async memberDayTasks(date, memberId, lang) {
      const tasks = all<TeamDayTaskRow>(
        `SELECT * FROM team_day_tasks WHERE date = ? AND member_id = ? ${DAY_TASK_ORDER}`,
        date,
        memberId,
      ).map(toDayTask);
      if (!lang) return tasks;
      const templates = new Map(readTemplates().map((x) => [x.id, x]));
      return tasks.map((x) => {
        const { titleMissing: _, ...shown } = localizeTask(
          x,
          x.templateId ? templates.get(x.templateId) : undefined,
          lang,
        );
        return shown;
      });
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
