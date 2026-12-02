import { formatDate, type TeamDayTask, type TeamMember } from '@app/shared';
import { MoreVertical } from 'lucide-react';
import { useState, type DragEvent, type ReactNode } from 'react';
import { Badge, Button, Checkbox, Dropdown, type DropdownItem } from '@/components/ui';
import { useConfirm } from '@/context/ConfirmContext';
import { useI18n } from '@/context/I18nContext';
import { useStock } from '@/context/StockContext';
import { cn } from '@/lib/cn';
import { groupStatus } from '@/lib/taskGroups';
import { DaysSince } from '../cleaning/DaysSince';
import { cleaningText } from '../rooms/roomText';
import { taskCleaningDays } from '../rooms/roomView';
import { TEMPLATE_DRAG } from './Library';
import { RoomPicker } from './RoomPicker';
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
  /**
   * The identical copies this card stands for (`task` = the first one). On the Day column dragging
   * moves only the first; the menu adds "Assign all to …" and removes them all. A member's group
   * (`task.memberId`, done and open copies together) shows "1/12 done"; the tick ticks the next
   * open copy (unticks the last done one when all are), and dragging, Assign to, Unassign and
   * Remove from day take one copy (the last open one); the menu adds "Assign all to …" and
   * "Unassign all".
   */
  copies?: TeamDayTask[];
  /** The card's bottom-right corner, under the ⋮ menu (the quantity stepper). */
  children?: ReactNode;
}

/**
 * One day task on the board: title (⭐), minutes, points, a done tick, and a menu (assign,
 * unassign, add another copy when its template still exists, remove) for keyboard and touch. Draggable with `TASK_DRAG`; a drop target too.
 * With several `copies` it shows a ×n badge and the menu acts on the group (see `copies`).
 */
export function TaskCard({ date, task, members, onDrop, copies = [task], children }: Props) {
  const { t } = useI18n();
  const tx = t.team.plan;
  const { data, addDayTask, moveDayTask, setDayTaskDone, removeDayTask } = useStock();
  const confirm = useConfirm();
  const many = copies.length > 1;
  const last = copies[copies.length - 1]!;
  const status = groupStatus(copies);
  /** A member's group: done and open copies together. */
  const memberGroup = many && !!task.memberId;
  /** The copy a one-copy action takes. */
  const one = memberGroup ? (status.lastOpen ?? last) : task;
  const tick = (done: boolean) => {
    const target = many ? (done ? status.nextOpen : status.lastDone) : task;
    if (target) setDayTaskDone(date, target.id, done);
  };
  const cleaning = task.kind === 'cleaning';
  const room = cleaning ? data.rooms.find((r) => r.id === task.roomId) : undefined;
  const [picking, setPicking] = useState(false);
  /** "General cleaning · 305" once a room is set. */
  const heading = room ? t.team.cleaningTask.withRoom(task.title, room.number) : task.title;
  const templateId = task.templateId;
  const canCopy = !!templateId && !!data.team?.templates.some((x) => x.id === templateId);

  /** One more copy of the same template, same owner, right after this one (or its group). */
  const addAnother = () => {
    const owner = (data.team?.days[date] ?? []).filter((x) => x.memberId === task.memberId);
    const at = owner.findIndex((x) => x.id === last.id);
    void addDayTask(date, templateId!, task.memberId, at + 1);
  };
  const drop = useDropTarget(BOARD_DRAGS, onDrop);
  const removeAll = async () => {
    const ok = await confirm({
      title: tx.removeAllTitle(copies.length, task.title),
      confirmLabel: tx.removeAll,
    });
    if (ok) copies.forEach((x) => removeDayTask(date, x.id));
  };

  const items: (DropdownItem | 'separator')[] = [
    ...members
      .filter((m) => m.id !== task.memberId)
      .flatMap((m) => [
        { label: tx.assignTo(m.name), onSelect: () => moveDayTask(date, one.id, m.id) },
        ...(many
          ? [
              {
                label: tx.assignAllTo(m.name),
                onSelect: () => copies.forEach((x) => moveDayTask(date, x.id, m.id)),
              },
            ]
          : []),
      ]),
    ...(task.memberId
      ? [{ label: tx.unassign, onSelect: () => moveDayTask(date, one.id, null) }]
      : []),
    ...(memberGroup
      ? [
          {
            label: tx.unassignAll,
            onSelect: () => copies.forEach((x) => moveDayTask(date, x.id, null)),
          },
        ]
      : []),
    ...(canCopy ? [{ label: tx.addAnother, onSelect: addAnother }] : []),
    'separator',
    many && !memberGroup
      ? { label: tx.removeAll, danger: true, onSelect: () => void removeAll() }
      : { label: tx.removeFromDay, danger: true, onSelect: () => removeDayTask(date, one.id) },
  ];

  return (
    <li
      draggable
      title={tx.drag}
      onDragStart={(e) => {
        e.dataTransfer.setData(TASK_DRAG, one.id);
        e.dataTransfer.effectAllowed = 'move';
      }}
      {...drop.props}
      className={cn(
        'flex cursor-grab items-start gap-2 rounded-md border border-border bg-surface p-3',
        status.allDone && 'bg-success-soft',
        drop.over && 'ring-2 ring-primary',
      )}
    >
      <Checkbox
        checked={status.allDone}
        onChange={(e) => tick(e.target.checked)}
        aria-label={tx.done(task.title)}
        title={tx.done(task.title)}
        className="mt-1"
      />
      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 items-center gap-2">
          <h4
            className={cn('truncate font-medium', status.allDone && 'text-fg-muted line-through')}
          >
            {task.special ? `${heading} ⭐` : heading}
          </h4>
          {many && <Badge>{tx.times(copies.length)}</Badge>}
        </div>
        {cleaning && (
          <RoomField
            date={date}
            task={task}
            room={room}
            readOnly={status.allDone}
            onPick={() => setPicking(true)}
          />
        )}
        {memberGroup && (
          <p className="text-sm font-medium">{t.myDay.groupDone(status.done, status.total)}</p>
        )}
        <div className="flex gap-3 text-sm text-fg-muted">
          <span>{t.team.library.min(task.minutes)}</span>
          <span>{t.team.library.pts(task.points)}</span>
        </div>
      </div>
      <div className="flex flex-col items-end justify-between gap-1 self-stretch">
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
        {children}
      </div>
      {picking && (
        <RoomPicker
          date={date}
          taskId={task.id}
          roomId={room?.id}
          onClose={() => setPicking(false)}
        />
      )}
    </li>
  );
}

/**
 * A General cleaning card's room: "Room: —" (warning tint, "Choose a room") or "Room 305" with the
 * broom days-since badge (`taskCleaningDays`). Clicking opens the `RoomPicker`; read-only when done.
 */
function RoomField({
  date,
  task,
  room,
  readOnly,
  onPick,
}: {
  date: string;
  task: TeamDayTask;
  room?: { id: string; number: string };
  readOnly: boolean;
  onPick: () => void;
}) {
  const { t } = useI18n();
  const tx = t.team.cleaningTask;
  const { data } = useStock();
  const badge = room && taskCleaningDays(data, room.id, formatDate(new Date()), task, date);
  const content = room ? (
    <>
      <span className="font-medium">{tx.room(room.number)}</span>
      {badge && (
        <DaysSince
          days={badge.days}
          color={badge.color}
          label={cleaningText(badge.days, badge.by, t.rooms)}
        />
      )}
    </>
  ) : (
    <>
      <span>{tx.noRoom}</span>
      <span className="font-medium">{tx.chooseRoom}</span>
    </>
  );
  const className = cn(
    'mt-1 flex items-center gap-2 rounded-md px-2 py-1 text-sm',
    room ? 'bg-surface-2' : 'bg-warning-soft text-warning',
  );
  if (readOnly) return <p className={className}>{content}</p>;
  return (
    <button
      type="button"
      draggable={false}
      onClick={onPick}
      title={room ? tx.changeRoom(room.number) : tx.chooseRoom}
      className={cn(className, 'focus-ring cursor-pointer hover:ring-1 hover:ring-border')}
    >
      {content}
    </button>
  );
}
