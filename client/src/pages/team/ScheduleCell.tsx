import { useRef, useState } from 'react';
import { useI18n } from '@/context/I18nContext';
import { useToast } from '@/context/ToastContext';
import { cn } from '@/lib/cn';
import { parseQty } from '@/lib/numbers';

/** Hours as shown in the grid: "8", "6.5" (in the UI language's decimal sign). */
export const hoursText = (hours: number, locale: string) =>
  hours.toLocaleString(locale, { maximumFractionDigits: 2 });

/** Typed hours → a valid value (0 = off), or undefined when it isn't 0–24 in quarter hours. */
export function readHours(text: string): number | undefined {
  const n = parseQty(text);
  if (n === null) return 0;
  if (n === undefined || n > 24 || !Number.isInteger(n * 4)) return undefined;
  return n;
}

interface Props {
  name: string;
  day: number;
  hours: number | undefined;
  weekend: boolean;
  today: boolean;
  onChange(hours: number): void;
}

/**
 * One member-day of the schedule. Empty = off: a click (or Enter) sets 8 h. A filled one opens a
 * small number field: Enter or leaving it saves (0 or empty = off), Escape cancels.
 */
export function ScheduleCell({ name, day, hours, weekend, today, onChange }: Props) {
  const { t, locale } = useI18n();
  const tx = t.team.schedule;
  const toast = useToast();
  const [editing, setEditing] = useState(false);
  const closed = useRef(false);

  const finish = (text: string | null) => {
    if (closed.current) return;
    closed.current = true;
    setEditing(false);
    if (text === null) return;
    const next = readHours(text);
    if (next === undefined) toast.error(tx.invalidHours);
    else if (next !== (hours ?? 0)) onChange(next);
  };

  return (
    <td
      className={cn(
        'h-9 min-w-9 border-l border-border p-0 text-center',
        weekend && 'bg-surface-2',
        today && 'outline-2 -outline-offset-2 outline-primary',
      )}
    >
      {editing ? (
        <input
          type="number"
          step={0.25}
          min={0}
          max={24}
          autoFocus
          aria-label={tx.hoursOf(name, day)}
          defaultValue={hours}
          className="no-spin h-9 w-12 bg-surface text-center text-sm text-fg outline-none"
          onBlur={(e) => finish(e.currentTarget.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') finish(e.currentTarget.value);
            if (e.key === 'Escape') finish(null);
          }}
        />
      ) : (
        <button
          type="button"
          aria-label={tx.cell(name, day)}
          title={tx.cell(name, day)}
          className={cn(
            'h-9 w-full min-w-9 text-sm hover:bg-primary-soft focus-visible:bg-primary-soft focus-visible:outline-none',
            hours !== undefined && 'bg-primary-soft font-medium text-primary',
          )}
          onClick={() => {
            if (hours === undefined) onChange(8);
            else {
              closed.current = false;
              setEditing(true);
            }
          }}
        >
          {hours !== undefined && hoursText(hours, locale)}
        </button>
      )}
    </td>
  );
}
