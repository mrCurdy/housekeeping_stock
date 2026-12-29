import {
  dayProgress,
  type DayProgress,
  type DayScore,
  levelFor,
  type MemberSalute,
  type MonthScore,
  type MyDayTask,
  type RoomNote,
  TEAM_LEVELS,
  type TeamLevel,
} from '@app/shared';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useI18n } from '@/context/I18nContext';
import { POLL_MS } from '@/context/StockContext';
import { useToast } from '@/context/ToastContext';
import { api, apiErrorMessage } from '@/lib/api';

/** The `/me/day` answer (also the answer of a done/undo). */
export interface MyDayData {
  member: { id: string; name: string; salute?: MemberSalute };
  date: string;
  /** A General cleaning task with an existing room carries it (`room`). */
  tasks: MyDayTask[];
  progress: DayProgress;
  /** Today's score and level (the level starts at Bronze every day). */
  today: DayScore;
  month: MonthScore;
  levels: { silver: number; gold: number };
}

/** The day after ticking (or unticking) one task, today's and the month's score moved the same way. */
function applyDone(d: MyDayData, id: string, done: boolean): MyDayData {
  const target = d.tasks.find((task) => task.id === id);
  if (!target || !!target.doneAt === done) return d;
  const tasks = d.tasks.map((task) => {
    if (task.id !== id) return task;
    const { doneAt: _, ...rest } = task;
    return done ? { ...rest, doneAt: new Date().toISOString() } : rest;
  });
  const sign = done ? 1 : -1;
  const move = <T extends { points: number; stars: number }>(s: T): T => ({
    ...s,
    points: Math.max(0, s.points + sign * target.points),
    stars: Math.max(0, s.stars + (target.special ? sign : 0)),
  });
  const day = move(d.today);
  const ratio = day.possible > 0 ? Math.min(1, day.points / day.possible) : 0;
  const today = { ...day, ratio, level: levelFor(ratio, d.levels) };
  return { ...d, tasks, progress: dayProgress(tasks), today, month: move(d.month) };
}

/** A level rise of today's level (only up: going down just switches the badge). */
export interface LevelUp {
  from: TeamLevel;
  to: TeamLevel;
}

const rank = (level: TeamLevel) => TEAM_LEVELS.indexOf(level);

/**
 * The member's own day from `/me/day`, refreshed every `POLL_MS` and on focus (not while a
 * done/undo is on its way). `setDone` ticks at once, then the server's answer replaces the state;
 * a failure shows a toast and reloads (and `setDone` answers false). A Done that crosses one of today's level thresholds sets `levelUp` (`{ from, to }`); one
 * that finishes the day sets `celebrate` (both cleared by the page).
 */
export function useMyDay() {
  const { t } = useI18n();
  const toast = useToast();
  const [day, setDay] = useState<MyDayData>();
  const [loadError, setLoadError] = useState<string>();
  const [levelUp, setLevelUp] = useState<LevelUp>();
  const [celebrate, setCelebrate] = useState(false);
  const current = useRef<MyDayData>(undefined);
  useEffect(() => {
    current.current = day;
  }, [day]);
  const pending = useRef(0);
  /** Bumped by every change, so an older poll answer can't overwrite it. */
  const version = useRef(0);

  const reload = useCallback(() => {
    const v = version.current;
    return api.get<MyDayData>('/me/day').then(
      (res) => {
        if (v === version.current && pending.current === 0) setDay(res);
        setLoadError(undefined);
      },
      (err: unknown) => setLoadError(apiErrorMessage(err, t)),
    );
  }, [t]);

  useEffect(() => {
    void reload();
    const refresh = () => {
      if (pending.current === 0 && !document.hidden) void reload();
    };
    const timer = setInterval(refresh, POLL_MS);
    window.addEventListener('focus', refresh);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', refresh);
    };
  }, [reload]);

  const setDone = useCallback(
    async (id: string, done: boolean) => {
      const v = ++version.current;
      pending.current++;
      const before = current.current;
      if (before) {
        const after = applyDone(before, id, done);
        current.current = after;
        setDay(after);
        if (done && rank(after.today.level) > rank(before.today.level)) {
          setLevelUp({ from: before.today.level, to: after.today.level });
        }
        if (done && after.progress.allDone && !before.progress.allDone) setCelebrate(true);
      }
      let failed = false;
      try {
        const res = await api.put<MyDayData>(`/me/tasks/${id}/done`, { done });
        if (v === version.current) setDay(res);
      } catch (err) {
        toast.error(t.common.notSaved, apiErrorMessage(err, t));
        failed = true;
      } finally {
        pending.current--;
      }
      if (failed) void reload();
      return !failed;
    },
    [reload, toast, t],
  );

  /** A note on the room of a done General cleaning task → the new note. */
  const addNote = useCallback(
    (id: string, text: string) => api.post<RoomNote>(`/me/tasks/${id}/note`, { text }),
    [],
  );

  const endLevelUp = useCallback(() => setLevelUp(undefined), []);
  const endCelebrate = useCallback(() => setCelebrate(false), []);

  return {
    day,
    loading: !day && !loadError,
    loadError,
    reload,
    setDone,
    addNote,
    levelUp,
    endLevelUp,
    celebrate,
    endCelebrate,
  };
}
