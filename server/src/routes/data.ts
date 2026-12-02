import { Router } from 'express';
import {
  addDays,
  backupSchema,
  can,
  formatDate,
  HISTORY_DAYS,
  type StockData,
  todayLocal,
} from '@app/shared';
import { allow } from '../auth/middleware';
import type { AppContext } from '../context';
import { HttpError } from '../lib/errors';

/** The whole dataset: read it, or replace it from a backup file. */
export function dataRouter({ db }: AppContext) {
  const r = Router();

  /**
   * The team (members, plans, schedule) goes only to sessions with the `team` permission. The
   * polled answer has team days only from today − HISTORY_DAYS − 2 on (the board can't open older
   * ones); `?full=1` (the Backup button) has everything.
   */
  r.get('/data', async (req, res) => {
    const full = req.query.full === '1';
    const teamFrom = full ? undefined : formatDate(addDays(todayLocal(), -HISTORY_DAYS - 2));
    const { team, ...rest }: StockData = await db.snapshot({ teamFrom });
    const data: StockData = can(req.role, 'team', req.settings) ? { ...rest, team } : rest;
    res.setHeader('Cache-Control', 'no-store');
    res.json(data);
  });

  /** Backup restore: replaces ALL data, room counts included. Accepts old-format backups too. */
  r.post('/restore', allow('restore'), async (req, res) => {
    const parsed = backupSchema.safeParse(req.body);
    if (!parsed.success) throw HttpError.badRequest('This file is not a Fomka backup');
    await db.replace(parsed.data);
    res.json(parsed.data);
  });

  return r;
}
