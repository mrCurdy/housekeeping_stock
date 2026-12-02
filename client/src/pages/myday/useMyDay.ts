import { dayProgress, type DayProgress, type MonthScore, type TeamDayTask } from '@app/shared';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useI18n } from '@/context/I18nContext';
import { POLL_MS } from '@/context/StockContext';
import { useToast } from '@/context/ToastContext';
import { api, apiErrorMessage } from '@/lib/api';

/** The `/me/day` answer (also the answer of a done/undo). */
export interface MyDayData {
  member: { id: string; name: string };
  date: string;
  tasks: TeamDayTask[];
  progress: DayProgress;
  month: MonthScore;
  levels: { silver: number; gold: number };
}

/**
 * The member's own day from `/me/day`, refreshed every `POLL_MS` and on focus (not while a
 * done/undo is on its way). `setDone` ticks at once, then the server's answer replaces the state;
 * a failure shows a toast and reloads.
 */
export function useMyDay() {
  const { t } = useI18n();
  const toast = useToast();
  const [day, setDay] = useState<MyDayData>();
  const [loadError, setLoadError] = useState<string>();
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
      setDay((d) => {
        if (!d) return d;
        const tasks = d.tasks.map((task) => {
          if (task.id !== id) return task;
          const { doneAt: _, ...rest } = task;
          return done ? { ...rest, doneAt: new Date().toISOString() } : rest;
        });
        return { ...d, tasks, progress: dayProgress(tasks) };
      });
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
      if (failed) await reload();
    },
    [reload, toast, t],
  );

  return { day, loading: !day && !loadError, loadError, reload, setDone };
}
