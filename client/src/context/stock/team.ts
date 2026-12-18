import {
  addDays,
  type DayTemplate,
  emptyTeam,
  formatDate,
  type MemberSalute,
  normalizeSalute,
  parseDateLocal,
  placeDayTask,
  retitleTemplate,
  type RoomColor,
  scalePoints,
  type TaskTemplate,
  type TeamData,
  type TeamDayTask,
  type TeamMember,
  type TemplateInput,
  type TemplatePatchInput,
} from '@app/shared';
import { api } from '@/lib/api';
import { moved, type Deps } from './shared';

/** The Team page's member profiles (`d.team` comes in `/data` for the admin only). */
export function teamMutations({ edit, send, data, lang }: Deps) {
  /** Changes one member on screen (nothing when the team or the member isn't loaded). */
  const member = (id: string, fn: (m: TeamMember) => void) =>
    edit('team', (d) => {
      const m = d.team?.members.find((x) => x.id === id);
      if (m) fn(m);
    });
  /** Replaces one day's task list on screen (an empty day isn't kept). */
  const day = (date: string, fn: (tasks: TeamDayTask[]) => TeamDayTask[]) =>
    edit('team', (d) => {
      const days: TeamData['days'] = (d.team ??= emptyTeam()).days;
      const next = fn(days[date] ?? []);
      if (next.length) days[date] = next;
      else delete days[date];
    });
  return {
    addMember: async (name: string, pin: string) => {
      const row = (await send(() => api.post<TeamMember>('/team/members', { name, pin }), {
        rethrow: true,
      }))!;
      edit('team', (d) => void (d.team ??= emptyTeam()).members.push(row));
      return row;
    },
    renameMember: (id: string, name: string) => {
      member(id, (m) => void (m.name = name));
      void send(() => api.patch(`/team/members/${id}`, { name }));
    },
    setMemberArchived: (id: string, archived: boolean) => {
      member(id, (m) => {
        if (archived) m.archived = true;
        else delete m.archived;
      });
      void send(() => api.patch(`/team/members/${id}`, { archived }));
    },
    setMemberSalute: (id: string, salute: MemberSalute) => {
      const s = normalizeSalute(salute);
      member(id, (m) => {
        if (s) m.salute = s;
        else delete m.salute;
      });
      void send(() => api.patch(`/team/members/${id}`, { salute: s ?? {} }));
    },
    setMemberColor: (id: string, color: RoomColor | undefined) => {
      member(id, (m) => {
        if (color) m.color = color;
        else delete m.color;
      });
      void send(() => api.patch(`/team/members/${id}`, { color: color ?? null }));
    },
    setMemberPin: async (id: string, pin: string) => {
      await send(() => api.put(`/team/members/${id}/pin`, { pin }), { rethrow: true });
    },
    removeMember: async (id: string) => {
      await send(() => api.delete(`/team/members/${id}`), { rethrow: true });
      edit('team', (d) => {
        if (d.team) d.team.members = d.team.members.filter((m) => m.id !== id);
      });
    },
    moveMember: (from: number, to: number) => {
      const next = moved(data.team?.members ?? [], from, to);
      if (!next) return;
      edit('team', (d) => void (d.team!.members = next));
      void send(() => api.put('/team/members/order', { ids: next.map((m) => m.id) }));
    },

    addTemplate: async (input: TemplateInput) => {
      const body = lang ? { ...input, lang } : input;
      const row = (await send(() => api.post<TaskTemplate>('/team/templates', body), {
        rethrow: true,
      }))!;
      edit('team', (d) => void (d.team ??= emptyTeam()).templates.push(row));
      return row;
    },
    editTemplate: (id: string, patch: TemplatePatchInput) => {
      edit('team', (d) => {
        const tpl = d.team?.templates.find((x) => x.id === id);
        if (!tpl) return;
        const { special, single, color, title, description, ...rest } = patch;
        const named = retitleTemplate(tpl, { title, description }, lang);
        delete tpl.titles;
        delete tpl.descriptions;
        Object.assign(tpl, named, rest);
        if (color) tpl.color = color;
        else if (color === null) delete tpl.color;
        if (special) tpl.special = true;
        else if (special === false) delete tpl.special;
        if (single) tpl.single = true;
        else if (single === false) delete tpl.single;
      });
      void send(() => api.patch(`/team/templates/${id}`, lang ? { ...patch, lang } : patch));
    },
    removeTemplate: (id: string) => {
      edit('team', (d) => {
        if (d.team) d.team.templates = d.team.templates.filter((x) => x.id !== id);
      });
      void send(() => api.delete(`/team/templates/${id}`));
    },
    moveTemplate: (from: number, to: number) => {
      const next = moved(data.team?.templates ?? [], from, to);
      if (!next) return;
      edit('team', (d) => void (d.team!.templates = next));
      void send(() => api.put('/team/templates/order', { ids: next.map((x) => x.id) }));
    },

    setHours: (memberId: string, date: string, hours: number) => {
      edit('team', (d) => {
        const schedule = (d.team ??= emptyTeam()).schedule;
        if (hours > 0) (schedule[memberId] ??= {})[date] = hours;
        else if (schedule[memberId]) {
          delete schedule[memberId][date];
          if (!Object.keys(schedule[memberId]).length) delete schedule[memberId];
        }
      });
      void send(() => api.put(`/team/schedule/${memberId}/${date}`, { hours }));
    },

    addDayTask: async (date: string, templateId: string, memberId?: string, index?: number) => {
      const row = await send(() =>
        api.post<TeamDayTask>(`/team/days/${date}/tasks`, { templateId, memberId, index }),
      );
      if (row) day(date, (tasks) => placeDayTask(tasks, row, index));
    },
    addDayTasks: async (
      date: string,
      templateId: string,
      count: number,
      memberId?: string,
      index?: number,
    ) => {
      const rows =
        count === 1
          ? await send(() =>
              api.post<TeamDayTask>(`/team/days/${date}/tasks`, { templateId, memberId, index }),
            ).then((row) => row && [row])
          : await send(() =>
              api.post<TeamDayTask[]>(`/team/days/${date}/tasks`, {
                templateId,
                memberId,
                index,
                count,
              }),
            );
      if (rows)
        day(date, (tasks) =>
          rows.reduce(
            (all, row, i) => placeDayTask(all, row, index === undefined ? undefined : index + i),
            tasks,
          ),
        );
    },
    copyDayToNext: async (date: string) => {
      const next = formatDate(addDays(parseDateLocal(date), 1));
      const res = await send(() =>
        api.post<{ tasks: TeamDayTask[] }>(`/team/days/${date}/copy-to-next`, {}),
      );
      if (!res) return undefined;
      day(next, () => res.tasks);
      return (data.team?.days[date] ?? []).length;
    },
    saveDayTemplate: async (name: string, date: string) => {
      const tpl = (await send(() => api.post<DayTemplate>('/team/day-templates', { name, date }), {
        rethrow: true,
      }))!;
      edit('team', (d) => {
        const team = (d.team ??= emptyTeam());
        team.dayTemplates = [...(team.dayTemplates ?? []), tpl];
        team.dayTemplateOf = { ...team.dayTemplateOf, [date]: tpl.id };
      });
      return tpl;
    },
    editDayTemplate: async (id: string, patch: { name?: string; fromDate?: string }) => {
      const tpl = (await send(() => api.patch<DayTemplate>(`/team/day-templates/${id}`, patch), {
        rethrow: true,
      }))!;
      edit('team', (d) => {
        const team = (d.team ??= emptyTeam());
        team.dayTemplates = (team.dayTemplates ?? []).map((x) => (x.id === id ? tpl : x));
      });
      return tpl;
    },
    removeDayTemplate: async (id: string) => {
      const ok = await send(() => api.delete(`/team/day-templates/${id}`).then(() => true));
      if (!ok) return;
      edit('team', (d) => {
        const team = (d.team ??= emptyTeam());
        const left = (team.dayTemplates ?? []).filter((x) => x.id !== id);
        const of = Object.entries(team.dayTemplateOf ?? {}).filter(([, t]) => t !== id);
        delete team.dayTemplates;
        delete team.dayTemplateOf;
        if (left.length) team.dayTemplates = left;
        if (of.length) team.dayTemplateOf = Object.fromEntries(of);
      });
    },
    applyDayTemplate: async (date: string, id: string) => {
      const res = await send(() =>
        api.post<{ tasks: TeamDayTask[] }>(`/team/days/${date}/apply-template`, { templateId: id }),
      );
      if (!res) return false;
      day(date, () => res.tasks);
      edit('team', (d) => {
        const team = (d.team ??= emptyTeam());
        team.dayTemplateOf = { ...team.dayTemplateOf, [date]: id };
      });
      return true;
    },
    moveDayTask: (date: string, id: string, memberId: string | null, index?: number) => {
      edit('team', (d) => {
        const team = (d.team ??= emptyTeam());
        const tasks = team.days[date] ?? [];
        const t = tasks.find((x) => x.id === id);
        if (!t) return;
        const { memberId: _old, ...rest } = t;
        team.days[date] = placeDayTask(tasks, memberId ? { ...rest, memberId } : rest, index);
      });
      void send(() => api.patch(`/team/days/${date}/tasks/${id}`, { memberId, index }));
    },
    setDayTaskDone: (date: string, id: string, done: boolean) => {
      day(date, (tasks) =>
        tasks.map((t) => {
          if (t.id !== id) return t;
          const { doneAt: _old, ...rest } = t;
          return done ? { ...rest, doneAt: new Date().toISOString() } : rest;
        }),
      );
      void send(() => api.put(`/team/days/${date}/tasks/${id}/done`, { done }));
    },
    setDayTaskRoom: (date: string, id: string, roomId: string | null) => {
      day(date, (tasks) =>
        tasks.map((t) => {
          if (t.id !== id) return t;
          const { roomId: _old, ...rest } = t;
          return roomId ? { ...rest, roomId } : rest;
        }),
      );
      void send(() => api.patch(`/team/days/${date}/tasks/${id}`, { roomId }));
    },
    setDayTaskMinutes: (date: string, ids: string[], minutes: number) => {
      day(date, (tasks) =>
        tasks.map((t) =>
          ids.includes(t.id)
            ? { ...t, minutes, points: scalePoints(t.points, t.minutes, minutes) }
            : t,
        ),
      );
      void send(() => api.patch(`/team/days/${date}/tasks/minutes`, { ids, minutes }));
    },
    removeDayTask: (date: string, id: string) => {
      day(date, (tasks) => tasks.filter((t) => t.id !== id));
      void send(() => api.delete(`/team/days/${date}/tasks/${id}`));
    },
  };
}
