import type { TeamDayTask, TeamMember } from '@app/shared';
import { MoreVertical } from 'lucide-react';
import type { DragEvent } from 'react';
import { Button, Checkbox, Dropdown, type DropdownItem } from '@/components/ui';
import { useI18n } from '@/context/I18nContext';
import { useStock } from '@/context/StockContext';
import { cn } from '@/lib/cn';
import { TEMPLATE_DRAG } from './Library';
import { useDropTarget } from './useDropTarget';

/** The drag data type of a day task; its value is the task id. */
export const TASK_DRAG = 'application/x-team-task';
export const BOARD_DRAGS = [TEMPLATE_DRAG, TASK_DRAG] as const;

interface Props {
  date: string;
  task: TeamDayTask;
  /** Members it can be assigned to from the menu (its own member left out here). */
  members: TeamMember[];
  /** A library card or a day task dropped on this card: it goes before it. */
  onDrop: (e: DragEvent) => void;
}

/**
 * One day task on the board: title (⭐), minutes, points, a done tick, and a menu (assign,
 * unassign, add another copy when its template still exists, remove) for keyboard and touch. Draggable with `TASK_DRAG`; a drop target too.
 */
export function TaskCard({ date, task, members, onDrop }: Props) {
  const { t } = useI18n();
  const tx = t.team.plan;
  const { data, addDayTask, moveDayTask, setDayTaskDone, removeDayTask } = useStock();
  const templateId = task.templateId;
  const canCopy = !!templateId && !!data.team?.templates.some((x) => x.id === templateId);

  /** One more copy of the same template, same owner, right after this one. */
  const addAnother = () => {
    const owner = (data.team?.days[date] ?? []).filter((x) => x.memberId === task.memberId);
    const at = owner.findIndex((x) => x.id === task.id);
    void addDayTask(date, templateId!, task.memberId, at + 1);
  };
  const drop = useDropTarget(BOARD_DRAGS, onDrop);

  const items: (DropdownItem | 'separator')[] = [
    ...members
      .filter((m) => m.id !== task.memberId)
      .map((m) => ({
        label: tx.assignTo(m.name),
        onSelect: () => moveDayTask(date, task.id, m.id),
      })),
    ...(task.memberId
      ? [{ label: tx.unassign, onSelect: () => moveDayTask(date, task.id, null) }]
      : []),
    ...(canCopy ? [{ label: tx.addAnother, onSelect: addAnother }] : []),
    'separator',
    { label: tx.removeFromDay, danger: true, onSelect: () => removeDayTask(date, task.id) },
  ];

  return (
    <li
      draggable
      title={tx.drag}
      onDragStart={(e) => {
        e.dataTransfer.setData(TASK_DRAG, task.id);
        e.dataTransfer.effectAllowed = 'move';
      }}
      {...drop.props}
      className={cn(
        'flex cursor-grab items-start gap-2 rounded-md border border-border bg-surface p-3',
        task.doneAt && 'bg-success-soft',
        drop.over && 'ring-2 ring-primary',
      )}
    >
      <Checkbox
        checked={!!task.doneAt}
        onChange={(e) => setDayTaskDone(date, task.id, e.target.checked)}
        aria-label={tx.done(task.title)}
        title={tx.done(task.title)}
        className="mt-1"
      />
      <div className="min-w-0 flex-1">
        <h4 className={cn('truncate font-medium', task.doneAt && 'text-fg-muted line-through')}>
          {task.special ? `${task.title} ⭐` : task.title}
        </h4>
        <div className="flex gap-3 text-sm text-fg-muted">
          <span>{t.team.library.min(task.minutes)}</span>
          <span>{t.team.library.pts(task.points)}</span>
        </div>
      </div>
      <Dropdown
        items={items}
        trigger={(props) => (
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={tx.actions(task.title)}
            title={tx.actions(task.title)}
            {...props}
          >
            <MoreVertical className="h-4 w-4" />
          </Button>
        )}
      />
    </li>
  );
}
