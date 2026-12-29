import type { TeamDayTask, TeamMember } from '@app/shared';
import { ArrowRight, Minus, Plus } from 'lucide-react';
import { useState, type DragEvent } from 'react';
import { Button, Input } from '@/components/ui';
import { useI18n } from '@/context/I18nContext';
import { useStock } from '@/context/StockContext';
import { groupStatus, planStepper, poolCopiesOf, STEPPER_MAX as MAX } from '@/lib/taskGroups';
import { TaskCard } from './TaskCard';

/** The most copies one POST may add (the server's `count` limit). */
const CHUNK = 20;

interface Props {
  date: string;
  /** Identical copies, in day order (one = a single task): unassigned, or `member`'s group. */
  copies: TeamDayTask[];
  members: TeamMember[];
  /** Member mode (the board's member panel): the stepper moves copies from/to the Day pool. */
  member?: TeamMember;
  onDrop: (e: DragEvent) => void;
  /** Day column only: the member whose tab is open; "→" sends one copy to the end of their list. */
  target?: TeamMember;
}

/**
 * A Day column card for one or more identical copies: `TaskCard` (group menu) plus a
 * stepper on its bottom row (right of minutes/points, wrapping below when narrow). At one copy it is only "+"; from two on it is
 * − [n] +. + adds a copy after the last one, − removes the last one (never below 1: removing the
 * task is the menu's job), typing a number (1–50, Enter/blur, clamped) adds or removes the
 * difference.
 *
 * Member mode (`member`): the Day column is the pool. + assigns one of the pool's open copies of the
 * same job (`planStepper`), or creates one for the member when there is none; − sends the last open
 * copy back to the pool (never below max(1, done copies)); typing moves the difference. Up to 50;
 * without the template, + only takes from the pool.
 *
 * A `single` (one per card) task is always one copy per card and has no stepper.
 */
export function TaskGroupCard({ date, copies, members, member, onDrop, target }: Props) {
  const { t } = useI18n();
  const tx = t.team.plan;
  const { data, addDayTasks, removeDayTask, moveDayTask } = useStock();
  const first = copies[0]!;
  const count = copies.length;
  /** What is typed, until Enter/blur applies it; otherwise the field shows the count. */
  const [draft, setDraft] = useState<string>();
  const text = draft ?? String(count);

  const templateId = first.templateId;
  const canAdd = !!templateId && !!data.team?.templates.some((x) => x.id === templateId);
  const dayTasks = data.team?.days[date] ?? [];
  const pool = member ? poolCopiesOf(dayTasks, first) : [];
  const bottom = Math.max(1, member ? groupStatus(copies).done : 1);
  /** One copy: only "+" (the − and the number appear from two copies on). */
  const compact = count <= 1;
  // #197: an archived member only gives tasks back.
  const top = member?.archived ? count : canAdd ? MAX : Math.min(MAX, count + pool.length);
  const label = member
    ? {
        more: tx.oneMoreFor(first.title, member.name),
        fewer: tx.oneFewerFor(first.title, member.name),
        count: tx.countFor(first.title, member.name),
      }
    : {
        more: tx.oneMore(first.title),
        fewer: tx.oneFewer(first.title),
        count: tx.countOf(first.title),
      };

  const add = async (n: number, memberId?: string) => {
    const unassigned = dayTasks.filter((x) => !x.memberId);
    let at = memberId ? undefined : unassigned.findIndex((x) => x.id === copies[count - 1]!.id) + 1;
    for (let left = n; left > 0; left -= CHUNK) {
      const size = Math.min(CHUNK, left);
      await addDayTasks(date, templateId!, size, memberId, at);
      if (at !== undefined) at += size;
    }
  };

  const setCount = async (n: number) => {
    if (member) {
      const plan = planStepper(pool, copies, n);
      plan.toMember.forEach((id) => moveDayTask(date, id, member.id));
      plan.toPool.forEach((id) => moveDayTask(date, id, null));
      if (plan.create > 0 && canAdd) await add(plan.create, member.id);
    } else if (n > count) await add(n - count);
    else copies.slice(Math.max(1, n)).forEach((x) => removeDayTask(date, x.id));
  };

  const apply = () => {
    // #198: nothing typed, nothing to apply (a card may hold more copies than the field allows).
    if (draft === undefined) return;
    const typed = Math.round(Number(text));
    const n = Math.min(top, Math.max(bottom, text.trim() && !Number.isNaN(typed) ? typed : count));
    setDraft(undefined);
    if (n !== count) void setCount(n);
  };

  const assign = target && !member && (
    <Button
      variant="ghost"
      size="icon-sm"
      onClick={() => moveDayTask(date, copies[count - 1]!.id, target.id)}
      aria-label={tx.assignTo(target.name)}
      title={tx.assignTo(target.name)}
    >
      <ArrowRight className="h-4 w-4" />
    </Button>
  );

  if (first.single)
    return (
      <TaskCard date={date} task={first} copies={copies} members={members} onDrop={onDrop}>
        {assign && (
          <div className="ml-auto flex items-center gap-1" onDragStart={(e) => e.preventDefault()}>
            {assign}
          </div>
        )}
      </TaskCard>
    );

  return (
    <TaskCard date={date} task={first} copies={copies} members={members} onDrop={onDrop}>
      <div className="ml-auto flex items-center gap-1" onDragStart={(e) => e.preventDefault()}>
        {!compact && (
          <>
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={() => void setCount(count - 1)}
              disabled={count <= bottom}
              aria-label={label.fewer}
              title={label.fewer}
            >
              <Minus className="h-4 w-4" />
            </Button>
            <Input
              type="number"
              inputMode="numeric"
              min={bottom}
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
              aria-label={label.count}
              className="h-8 w-14 text-center"
            />
          </>
        )}
        <Button
          variant="ghost"
          size="icon-sm"
          onClick={() => void setCount(count + 1)}
          disabled={count >= top}
          aria-label={label.more}
          title={label.more}
        >
          <Plus className="h-4 w-4" />
        </Button>
        {assign}
      </div>
    </TaskCard>
  );
}
