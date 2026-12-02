import { dayProgress, type TeamDayTask, type TeamMember } from '@app/shared';
import { CalendarCheck } from 'lucide-react';
import type { DragEvent } from 'react';
import { Card, CardBody, CardHeader, CardTitle, EmptyState } from '@/components/ui';
import { useI18n } from '@/context/I18nContext';
import { cn } from '@/lib/cn';
import { groupDayTasks } from '@/lib/taskGroups';
import { BOARD_DRAGS } from './TaskCard';
import { TaskGroupCard } from './TaskGroupCard';
import { useDropTarget } from './useDropTarget';

interface Props {
  date: string;
  /** The day pool (unassigned tasks), in order. */
  tasks: TeamDayTask[];
  /** Minutes of every task of the day (assigned or not), for the footer. */
  wholeMinutes: number;
  members: TeamMember[];
  /** A drop on the column (`beforeId` missing) or on one of its cards. */
  onDrop: (e: DragEvent, beforeId?: string) => void;
}

/**
 * The day pool: the day's unassigned tasks, identical copies as one card with a quantity
 * stepper (`groupDayTasks`, display only), scrolling on their own, and a footer that stays
 * visible with their total and the whole day's planned time.
 */
export function DayColumn({ date, tasks, wholeMinutes, members, onDrop }: Props) {
  const { t } = useI18n();
  const tx = t.team.plan;
  const drop = useDropTarget(BOARD_DRAGS, (e) => onDrop(e));
  return (
    <Card
      role="region"
      aria-label={tx.day}
      {...drop.props}
      className={cn('flex min-h-0 min-w-0 flex-col', drop.over && 'ring-2 ring-primary')}
    >
      <CardHeader>
        <CardTitle>{tx.day}</CardTitle>
      </CardHeader>
      <CardBody className="min-h-0 flex-1 overflow-y-auto">
        {tasks.length === 0 ? (
          <EmptyState icon={<CalendarCheck />} title={tx.dayEmpty} />
        ) : (
          <ul aria-label={tx.day} className="flex flex-col gap-2">
            {groupDayTasks(tasks).map((copies) => (
              <TaskGroupCard
                key={copies[0]!.id}
                date={date}
                copies={copies}
                members={members}
                onDrop={(e) => onDrop(e, copies[0]!.id)}
              />
            ))}
          </ul>
        )}
      </CardBody>
      <div className="border-t border-border px-5 py-3">
        <p className="font-medium">{tx.total(t.myDay.duration(dayProgress(tasks).totalMinutes))}</p>
        <p className="text-sm text-fg-muted">{tx.wholeDay(t.myDay.duration(wholeMinutes))}</p>
      </div>
    </Card>
  );
}
