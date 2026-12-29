import {
  addDays,
  DAYS_AHEAD,
  formatDate,
  HISTORY_DAYS,
  parseDateLocal,
  todayLocal,
} from '@app/shared';
import { createContext, use, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

/** Days you can navigate to, relative to today. The Stock overview shows exactly this range. */
export const DAYS_BACK = HISTORY_DAYS;
export { DAYS_AHEAD };

interface DateState {
  /** Selected day, 'YYYY-MM-DD' */
  date: string;
  today: string;
  minDate: string;
  maxDate: string;
  canPrev: boolean;
  canNext: boolean;
  /** Selects a day; ignored outside minDate … maxDate */
  setDate(date: string): void;
  prevDay(): void;
  nextDay(): void;
  goToToday(): void;
}

function boundsFor(today: string) {
  const t = parseDateLocal(today);
  return {
    minDate: formatDate(addDays(t, -DAYS_BACK)),
    maxDate: formatDate(addDays(t, DAYS_AHEAD)),
  };
}

const DateContext = createContext<DateState | null>(null);

/** The selected day, shared by every page (so switching pages keeps it). */
export function DateProvider({ children }: { children: ReactNode }) {
  const [today, setToday] = useState(() => formatDate(todayLocal()));
  const [date, setDateState] = useState(today);
  const todayRef = useRef(today);

  // The local day can change while the page stays open: re-check on focus/visibility and every minute.
  useEffect(() => {
    const refresh = () => {
      const next = formatDate(todayLocal());
      const old = todayRef.current;
      if (next === old) return;
      todayRef.current = next;
      setToday(next);
      setDateState((d) => {
        if (d === old) return next;
        const { minDate, maxDate } = boundsFor(next);
        return d < minDate ? minDate : d > maxDate ? maxDate : d;
      });
    };
    const onVisible = () => {
      if (document.visibilityState === 'visible') refresh();
    };
    const timer = setInterval(refresh, 60_000);
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);

  const value = useMemo<DateState>(() => {
    const { minDate, maxDate } = boundsFor(today);
    const setDate = (d: string) => {
      if (d >= minDate && d <= maxDate) setDateState(d);
    };
    const shift = (n: number) => setDate(formatDate(addDays(parseDateLocal(date), n)));
    return {
      date,
      today,
      minDate,
      maxDate,
      canPrev: date > minDate,
      canNext: date < maxDate,
      setDate,
      prevDay: () => shift(-1),
      nextDay: () => shift(1),
      goToToday: () => setDateState(today),
    };
  }, [today, date]);

  return <DateContext value={value}>{children}</DateContext>;
}

export function useSelectedDate() {
  const ctx = use(DateContext);
  if (!ctx) throw new Error('useSelectedDate must be used inside <DateProvider>');
  return ctx;
}
