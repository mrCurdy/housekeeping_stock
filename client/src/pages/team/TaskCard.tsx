import { formatDate, type TeamDayTask, type TeamMember } from '@app/shared';
import { MoreVertical } from 'lucide-react';
import { useState, type DragEvent, type ReactNode } from 'react';
import { Button, Dropdown, type DropdownItem } from '@/components/ui';
import { useConfirm } from '@/context/ConfirmContext';
import { useI18n } from '@/context/I18nContext';
import { useStock } from '@/context/StockContext';
import { cn } from '@/lib/cn';
import { ROOM_COLOR_CLASSES } from '@/lib/roomColors';
import { groupStatus } from '@/lib/taskGroups';
import { useUntranslated } from '@/lib/untranslated';
import { DaysSince } from '../cleaning/DaysSince';
import { cleaningText } from '../rooms/roomText';
import { taskCleaningDays } from '../rooms/roomView';
import { TEMPLATE_DRAG } from './Library';
import { LastDone } from './LastDone';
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
   * (`task.memberId`, done and open copies together) shows "1/12 done"; and dragging, Assign to, Unassign and
   * Remove from day take one copy (the last open one); the menu adds "Assign all to …" and
   * "Unassign all".
   */
  copies?: TeamDayTask[];
  /** The card's bottom row, right of minutes and points (the quantity stepper); wraps below when narrow. */
  children?: ReactNode;
}

/**
 * One day task on the board: title (⭐), minutes, points, and a menu (assign,
 * unassign, add another copy when its template still exists, remove) for keyboard and touch. Draggable with `TASK_DRAG` (comma-joined ids: every open copy); a drop target too.
 * With several `copies` the menu acts on the group (see `copies`).
 */
export function TaskCard({ date, task, members, onDrop, copies = [task], children }: Props) {
  const { t } = useI18n();
  const untranslated = useUntranslated();
  const tx = t.team.plan;
  const { data, addDayTask, moveDayTask, removeDayTask, setDayTaskMinutes } = useStock();
  const confirm = useConfirm();
  const many = copies.length > 1;
  const last = copies[copies.length - 1]!;
  const status = groupStatus(copies);
  /** A member's group: done and open copies together. */
  const memberGroup = many && !!task.memberId;
  /** The copy a one-copy action takes. */
  const one = memberGroup ? (status.lastOpen ?? last) : task;
  const cleaning = task.kind === 'cleaning';
  const room = cleaning ? data.rooms.find((r) => r.id === task.roomId) : undefined;
  const [picking, setPicking] = useState(false);
  /** "General cleaning · 305" once a room is set. */
  const heading = room ? t.team.cleaningTask.withRoom(task.title, room.number) : task.title;
  const templateId = task.templateId;
  const template = templateId ? data.team?.templates.find((x) => x.id === templateId) : undefined;
  const canCopy = !!template;
  /** #053: the library task's colour (read live, so a change shows on every copy). */
  const colour = template?.color && ROOM_COLOR_CLASSES[template.color];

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
      data-flow-id={task.id}
      title={tx.drag}
      onDragStart={(e) => {
        const open = copies.filter((x) => !x.doneAt);
        e.dataTransfer.setData(TASK_DRAG, (open.length ? open : [one]).map((x) => x.id).join(','));
        e.dataTransfer.effectAllowed = 'move';
      }}
      {...drop.props}
      className={cn(
        'flex cursor-grab flex-col gap-1 rounded-md border border-border bg-surface p-3',
        colour && ['border-l-4', colour.stripe, colour.soft],
        status.allDone && 'bg-success-soft',
        drop.over && 'ring-2 ring-primary',
      )}
    >
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <h4
            className={cn(
              'line-clamp-2 break-words font-medium',
              status.allDone && 'text-fg-muted line-through',
            )}
          >
            <span {...untranslated({ nameMissing: task.titleMissing })}>
              {task.special ? `${heading} ⭐` : heading}
            </span>
          </h4>
          {cleaning && (
            <RoomField
              date={date}
              task={task}
              room={room}
              readOnly={status.allDone}
              onPick={() => setPicking(true)}
            />
          )}
          <LastDone templateId={task.templateId} />
          {memberGroup && (
            <p className="text-sm font-medium">{t.myDay.groupDone(status.done, status.total)}</p>
          )}
        </div>
        <div className="shrink-0">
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
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <div className="flex gap-3 text-sm text-fg-muted">
          <MinutesField
            value={task.minutes}
            label={tx.minutesLabel}
            onSave={(m) =>
              setDayTaskMinutes(
                date,
                copies.map((x) => x.id),
                m,
              )
            }
          />
          <span>{t.team.library.pts(task.points)}</span>
        </div>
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

/** "30 min" as a button; click turns it into a number input (Enter/blur saves, Esc cancels). */
function MinutesField({
  value,
  label,
  onSave,
}: {
  value: number;
  label: string;
  onSave: (minutes: number) => void;
}) {
  const { t } = useI18n();
  const [text, setText] = useState<string | null>(null);
  const finish = (save: boolean) => {
    const n = Number(text);
    setText(null);
    if (save && Number.isInteger(n) && n >= 1 && n <= 600 && n !== value) onSave(n);
  };
  if (text === null)
    return (
      <button
        type="button"
        draggable={false}
        onClick={() => setText(String(value))}
        className="focus-ring cursor-pointer rounded-sm hover:underline"
      >
        {t.team.library.min(value)}
      </button>
    );
  return (
    <input
      type="number"
      autoFocus
      draggable={false}
      min={1}
      max={600}
      aria-label={label}
      value={text}
      onChange={(e) => setText(e.target.value)}
      onBlur={() => finish(true)}
      onKeyDown={(e) => {
        if (e.key === 'Enter') finish(true);
        if (e.key === 'Escape') finish(false);
      }}
      className="focus-ring w-16 rounded-sm border border-border bg-surface px-1 text-fg"
    />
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
