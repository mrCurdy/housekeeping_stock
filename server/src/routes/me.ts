import { Router } from 'express';
import {
  DEFAULT_TEAM_LEVELS,
  emptyTeam,
  type DoneInput,
  dayProgress,
  doneSchema,
  formatDate,
  memberDay,
  monthScore,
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
    const team = (await db.snapshot()).team ?? emptyTeam();
    const member = found(team.members.find((m) => m.id === memberId) ?? null, 'Member');
    const date = formatDate(todayLocal());
    const tasks = memberDay(team, date, memberId);
    // Level thresholds come from settings.teamLevels once that setting exists (issue 011).
    const levels = { ...DEFAULT_TEAM_LEVELS };
    return {
      member: { id: member.id, name: member.name },
      date,
      tasks,
      progress: dayProgress(tasks),
      month: monthScore(team, memberId, date, levels),
      levels,
    };
  };

  r.get('/day', async (req, res) => {
    res.json(await dayFor(req.memberId!));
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
