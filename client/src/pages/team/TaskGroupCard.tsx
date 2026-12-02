import type { TeamDayTask, TeamMember } from '@app/shared';
import { Minus, Plus } from 'lucide-react';
import { useState, type DragEvent } from 'react';
import { Button, Input } from '@/components/ui';
import { useConfirm } from '@/context/ConfirmContext';
import { useI18n } from '@/context/I18nContext';
import { useStock } from '@/context/StockContext';
import { TaskCard } from './TaskCard';

const MAX = 50;
/** The most copies one POST may add (the server's `count` limit). */
const CHUNK = 20;

interface Props {
  date: string;
  /** Identical unassigned copies, in day order (one = a single task). */
  copies: TeamDayTask[];
  members: TeamMember[];
  onDrop: (e: DragEvent) => void;
}

/**
 * A Day column card for one or more identical copies: `TaskCard` (×n badge, group menu) plus a
 * − [n] + stepper. + adds a copy after the last one, − removes the last one (at 1 it asks, then
 * removes the task), typing a number (1–50, Enter/blur) adds or removes the difference.
 */
export function TaskGroupCard({ date, copies, members, onDrop }: Props) {
  const { t } = useI18n();
  const tx = t.team.plan;
  const { data, addDayTasks, removeDayTask } = useStock();
  const confirm = useConfirm();
  const first = copies[0]!;
  const count = copies.length;
  /** What is typed, until Enter/blur applies it; otherwise the field shows the count. */
  const [draft, setDraft] = useState<string>();
  const text = draft ?? String(count);

  const templateId = first.templateId;
  const canAdd = !!templateId && !!data.team?.templates.some((x) => x.id === templateId);
  const top = canAdd ? MAX : count;

  const add = async (n: number) => {
    const pool = (data.team?.days[date] ?? []).filter((x) => !x.memberId);
    let at = pool.findIndex((x) => x.id === copies[count - 1]!.id) + 1;
    for (let left = n; left > 0; left -= CHUNK) {
      const size = Math.min(CHUNK, left);
      await addDayTasks(date, templateId!, size, undefined, at);
      at += size;
    }
  };

  const setCount = async (n: number) => {
    if (n > count) await add(n - count);
    else if (n >= 1) copies.slice(n).forEach((x) => removeDayTask(date, x.id));
    else if (await confirm({ title: tx.removeTitle(first.title), confirmLabel: tx.removeFromDay }))
      removeDayTask(date, first.id);
  };

  const apply = () => {
    const n = Math.min(top, Math.max(1, Math.round(Number(text)) || count));
    setDraft(undefined);
    if (n !== count) void setCount(n);
  };

  return (
    <TaskCard date={date} task={first} copies={copies} members={members} onDrop={onDrop}>
      <div className="mt-1 flex items-center gap-1" onDragStart={(e) => e.preventDefault()}>
        <Button
          variant="ghost"
          size="icon-sm"
          onClick={() => void setCount(count - 1)}
          aria-label={tx.oneFewer(first.title)}
          title={tx.oneFewer(first.title)}
        >
          <Minus className="h-4 w-4" />
        </Button>
        <Input
          type="number"
          inputMode="numeric"
          min={1}
          max={top}
          value={text}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              e.currentTarget.blur(); // blur applies it, once
            }
            if (e.key === 'Escape') setDraft(undefined);
          }}
          onBlur={apply}
          aria-label={tx.countOf(first.title)}
          className="h-8 w-16 text-center"
        />
        <Button
          variant="ghost"
          size="icon-sm"
          onClick={() => void setCount(count + 1)}
          disabled={!canAdd || count >= MAX}
          aria-label={tx.oneMore(first.title)}
          title={tx.oneMore(first.title)}
        >
          <Plus className="h-4 w-4" />
        </Button>
      </div>
    </TaskCard>
  );
}
