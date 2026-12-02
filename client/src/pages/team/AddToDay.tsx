import type { TaskTemplate } from '@app/shared';
import { CalendarPlus, Minus, Plus } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Button, Input } from '@/components/ui';
import { useI18n } from '@/context/I18nContext';
import { useStock } from '@/context/StockContext';

const MAX = 20;
const clamp = (n: number) => Math.min(MAX, Math.max(1, Math.round(n) || 1));

/**
 * A library card's "Add to day" button: it opens a small popover with − [n] + (1–20, default 1,
 * typing allowed) and "Add ×n" (Enter adds, Escape or a click outside closes). The copies go to the
 * day pool, one after another.
 */
export function AddToDay({ date, template }: { date: string; template: TaskTemplate }) {
  const { t } = useI18n();
  const tx = t.team.plan;
  const { addDayTasks } = useStock();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('1');
  const ref = useRef<HTMLDivElement>(null);
  const count = clamp(Number(text));

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [open]);

  const add = () => {
    setOpen(false);
    void addDayTasks(date, template.id, count);
  };

  return (
    <div ref={ref} className="relative">
      <Button
        variant="ghost"
        size="icon-sm"
        onClick={() => {
          setText('1');
          setOpen((o) => !o);
        }}
        aria-label={tx.addToDay(template.title)}
        title={tx.addToDay(template.title)}
        aria-expanded={open}
      >
        <CalendarPlus className="h-4 w-4" />
      </Button>
      {open && (
        <div
          role="group"
          aria-label={tx.addToDay(template.title)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') setOpen(false);
            if (e.key === 'Enter') {
              e.preventDefault();
              add();
            }
          }}
          className="absolute right-0 z-20 mt-1 flex w-56 cursor-default flex-col gap-2 rounded-md border border-border bg-surface p-3 shadow-lg"
        >
          <span className="text-sm font-medium">{tx.howMany}</span>
          <div className="flex items-center gap-1">
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={() => setText(String(clamp(count - 1)))}
              disabled={count <= 1}
              aria-label={tx.fewer}
              title={tx.fewer}
            >
              <Minus className="h-4 w-4" />
            </Button>
            <Input
              type="number"
              inputMode="numeric"
              min={1}
              max={MAX}
              value={text}
              onChange={(e) => setText(e.target.value)}
              onBlur={() => setText(String(count))}
              aria-label={tx.howMany}
              autoFocus
              className="w-16 text-center"
            />
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={() => setText(String(clamp(count + 1)))}
              disabled={count >= MAX}
              aria-label={tx.more}
              title={tx.more}
            >
              <Plus className="h-4 w-4" />
            </Button>
          </div>
          <Button size="sm" onClick={add}>
            {tx.addCount(count)}
          </Button>
        </div>
      )}
    </div>
  );
}
