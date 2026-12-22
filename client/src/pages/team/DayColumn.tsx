import {
  addDays,
  dayMatchesTemplate,
  dayProgress,
  formatDate,
  parseDateLocal,
  type RoomColor,
  type TeamDayTask,
  type TeamMember,
} from '@app/shared';
import { CalendarCheck, ChevronDown, Pencil, Trash2 } from 'lucide-react';
import { useState, type DragEvent } from 'react';
import {
  Button,
  Card,
  CardBody,
  CardHeader,
  CardTitle,
  Dropdown,
  EmptyState,
} from '@/components/ui';
import { useConfirm } from '@/context/ConfirmContext';
import { useI18n } from '@/context/I18nContext';
import { useStock } from '@/context/StockContext';
import { useToast } from '@/context/ToastContext';
import { cn } from '@/lib/cn';
import { ROOM_COLOR_CLASSES } from '@/lib/roomColors';
import { dayEntries } from '@/lib/taskGroups';
import { BOARD_DRAGS } from './TaskCard';
import { DayTemplateDialog } from './DayTemplateDialog';
import { TaskGroupCard } from './TaskGroupCard';
import { useDropTarget } from './useDropTarget';

interface Props {
  date: string;
  /** The day pool (unassigned tasks), in order. */
  tasks: TeamDayTask[];
  /** Every task of the day (assigned or not), in Day order: the list and the footer's whole day. */
  all: TeamDayTask[];
  /** Assign targets for the cards' menus. */
  members: TeamMember[];
  /** Every member, for the grey cards' names. */
  everyone: TeamMember[];
  /** The member whose tab is open: the cards' "→" assigns to them. */
  target?: TeamMember;
  /** A drop on the column (`beforeId` missing) or on one of its cards. */
  onDrop: (e: DragEvent, beforeId?: string) => void;
}

/**
 * The day pool: the day's unassigned tasks, identical copies as one card with a quantity
 * stepper (`groupDayTasks`, display only), and for the copies assigned to members a grey card per
 * task + member (`dayEntries`: not draggable, no stepper), so the day's list keeps every task in
 * Day order. Scrolls on its own; the footer stays visible with the pool's total and the whole
 * day's planned time.
 */
export function DayColumn({ date, tasks, all, members, everyone, target, onDrop }: Props) {
  const { t } = useI18n();
  const tx = t.team.plan;
  const confirm = useConfirm();
  const toast = useToast();
  const { data, copyDayToNext, applyDayTemplate, removeDayTemplate } = useStock();
  const dx = tx.dayTemplates;
  const [dialog, setDialog] = useState<'save' | 'edit'>();
  const templates = data.team?.dayTemplates ?? [];
  const chosen = templates.find((x) => x.id === data.team?.dayTemplateOf?.[date]);
  const past = date < formatDate(new Date());
  const tomorrowCount = (data.team?.days[formatDate(addDays(parseDateLocal(date), 1))] ?? [])
    .length;
  const apply = async () => {
    if (tomorrowCount > 0) {
      const ok = await confirm({
        title: tx.applyTitle,
        description: tx.applyText(tomorrowCount),
        confirmLabel: tx.applyConfirm,
      });
      if (!ok) return;
    }
    const n = await copyDayToNext(date);
    if (n !== undefined) toast.success(tx.applied(n));
  };
  const choose = async (id: string, name: string, count: number) => {
    if (all.some((x) => !x.doneAt)) {
      const ok = await confirm({
        title: dx.replaceTitle(name),
        description: dx.replaceText,
        confirmLabel: dx.replaceConfirm,
      });
      if (!ok) return;
    }
    if (await applyDayTemplate(date, id)) toast.success(dx.planned(name, count));
  };
  const remove = async (id: string, name: string) => {
    const ok = await confirm({
      title: dx.removeTitle(name),
      description: dx.removeText,
      confirmLabel: dx.removeConfirm,
      danger: true,
    });
    if (ok) await removeDayTemplate(id);
  };
  const drop = useDropTarget(BOARD_DRAGS, (e) => onDrop(e));
  const nameOf = (id: string) => everyone.find((m) => m.id === id)?.name ?? '?';
  const wholeMinutes = all.reduce((sum, x) => sum + x.minutes, 0);
  return (
    <Card
      role="region"
      aria-label={tx.day}
      {...drop.props}
      className={cn('flex min-h-0 min-w-0 flex-col', drop.over && 'ring-2 ring-primary')}
    >
      <CardHeader className="flex-col items-stretch gap-2">
        <div data-row="1" className="flex min-w-0 items-center justify-between gap-2">
          <CardTitle>{tx.day}</CardTitle>
          {!past && (
            <Button
              size="sm"
              variant="secondary"
              className="min-w-0"
              disabled={all.length === 0}
              onClick={() => void apply()}
            >
              <span className="truncate">{tx.applyTomorrow}</span>
            </Button>
          )}
        </div>
        {!past && (
          <div data-row="2" className="flex min-w-0 items-center justify-between gap-2">
            <Dropdown
              trigger={(props) => (
                <Button size="sm" variant="secondary" className="min-w-0" {...props}>
                  <span className="truncate">{dx.choose}</span>
                  <ChevronDown className="h-4 w-4 shrink-0" aria-hidden />
                </Button>
              )}
              items={
                templates.length === 0
                  ? [{ label: dx.none, disabled: true, onSelect: () => undefined }]
                  : templates.map((x) => ({
                      label: x.id === chosen?.id ? `✓ ${x.name}` : x.name,
                      onSelect: () => void choose(x.id, x.name, x.tasks.length),
                    }))
              }
            />
            <Button
              size="sm"
              variant="secondary"
              className="min-w-0"
              disabled={all.length === 0}
              onClick={() => setDialog('save')}
            >
              <span className="truncate">{dx.save}</span>
            </Button>
          </div>
        )}
      </CardHeader>
      <CardBody className="min-h-0 flex-1 overflow-y-auto">
        {all.length === 0 ? (
          <EmptyState icon={<CalendarCheck />} title={tx.dayEmpty} />
        ) : (
          <ul aria-label={tx.day} className="flex flex-col gap-2">
            {dayEntries(all).map(({ copies, memberId }) =>
              memberId ? (
                <AssignedCard
                  key={copies[0]!.id}
                  copies={copies}
                  name={nameOf(memberId)}
                  color={everyone.find((m) => m.id === memberId)?.color}
                />
              ) : (
                <TaskGroupCard
                  key={copies[0]!.id}
                  date={date}
                  copies={copies}
                  members={members}
                  target={target}
                  onDrop={(e) => onDrop(e, copies[0]!.id)}
                />
              ),
            )}
          </ul>
        )}
      </CardBody>
      <div className="border-t border-border px-5 py-3">
        {chosen && (
          <div className="mb-2 flex items-center justify-between gap-2 text-sm">
            <span className="min-w-0 truncate">{dx.current(chosen.name)}</span>
            <span className="flex shrink-0 gap-1">
              <Button
                size="icon-sm"
                variant="ghost"
                title={dx.edit}
                aria-label={dx.edit}
                onClick={() => setDialog('edit')}
              >
                <Pencil className="h-4 w-4" aria-hidden />
              </Button>
              <Button
                size="icon-sm"
                variant="ghost"
                title={dx.remove}
                aria-label={dx.remove}
                onClick={() => void remove(chosen.id, chosen.name)}
              >
                <Trash2 className="h-4 w-4" aria-hidden />
              </Button>
            </span>
          </div>
        )}
        <p className="font-medium">{tx.left(t.myDay.duration(dayProgress(tasks).totalMinutes))}</p>
        <p className="text-sm text-fg-muted">{tx.wholeDay(t.myDay.duration(wholeMinutes))}</p>
      </div>
      {dialog && (
        <DayTemplateDialog
          date={date}
          template={dialog === 'edit' ? chosen : undefined}
          differsFrom={
            dialog === 'save' && chosen && !dayMatchesTemplate(all, chosen) ? chosen : undefined
          }
          onClose={() => setDialog(undefined)}
        />
      )}
    </Card>
  );
}

/**
 * A grey Day card: a member's copies of one task ("Room cleaning ×3 · Maria", ✓ done count). The
 * member's board colour (#054) is a left stripe; the card stays muted.
 */
function AssignedCard({
  copies,
  name,
  color,
}: {
  copies: TeamDayTask[];
  name: string;
  color?: RoomColor;
}) {
  const { t } = useI18n();
  const tx = t.team.plan;
  const done = copies.filter((x) => x.doneAt).length;
  return (
    <li
      title={tx.assignedTo(name)}
      className={cn(
        'flex items-center justify-between gap-2 rounded-lg border border-border bg-surface-2 px-3 py-2 text-sm text-fg-muted',
        color && ['border-l-4', ROOM_COLOR_CLASSES[color].stripe],
      )}
    >
      <span className="min-w-0 truncate">
        {tx.assignedCard(copies[0]!.title, copies.length, name)}
      </span>
      {done > 0 && <span className="shrink-0 text-xs">{tx.assignedDone(done)}</span>}
    </li>
  );
}
