import {
  dayProgress,
  type MemberLoad,
  type TeamDayTask,
  type TeamLevel,
  type TeamMember,
} from '@app/shared';
import type { DragEvent } from 'react';
import { Badge, CardBody, CardHeader, CardTitle, LevelBadge } from '@/components/ui';
import { useI18n } from '@/context/I18nContext';
import { cn } from '@/lib/cn';
import { groupMemberTasks } from '@/lib/taskGroups';
import { BOARD_DRAGS } from './TaskCard';
import { TaskGroupCard } from './TaskGroupCard';
import { useDropTarget } from './useDropTarget';

interface Props {
  date: string;
  member: TeamMember;
  tasks: TeamDayTask[];
  load: MemberLoad;
  /** The member's level on the board's day (`dayScore`). */
  level: TeamLevel;
  /** Assign targets for the cards' menus. */
  members: TeamMember[];
  onDrop: (e: DragEvent, beforeId?: string) => void;
}

/**
 * The open employee tab's panel, one member's day: name, "planned / scheduled" with a load bar (red when over), the done %
 * and the tasks (scrolling on their own; identical copies as one card "×12 · 1/12 done", `groupMemberTasks`, with a − [n] + stepper that moves copies from/to the Day pool, `TaskGroupCard` member mode), with the member's level badge for that day. A member with tasks
 * but no hours is marked "Not scheduled". The whole panel is a drop target (append, or before a card).
 */
export function MemberPanel({ date, member, tasks, load, level, members, onDrop }: Props) {
  const { t } = useI18n();
  const tx = t.team.plan;
  const drop = useDropTarget(BOARD_DRAGS, (e) => onDrop(e));
  const scheduled = Math.round(load.hours * 60);
  const width =
    scheduled > 0 ? Math.min(100, (load.minutes / scheduled) * 100) : load.over ? 100 : 0;
  return (
    <div
      role="region"
      aria-label={member.name}
      {...drop.props}
      className={cn('flex min-h-0 flex-1 flex-col rounded-lg', drop.over && 'ring-2 ring-primary')}
    >
      <CardHeader>
        <div className="flex items-center justify-between gap-2">
          <CardTitle className="truncate">{member.name}</CardTitle>
          {load.hours === 0 ? (
            <Badge tone="warning">{tx.notScheduled}</Badge>
          ) : (
            load.over && <Badge tone="danger">{tx.over}</Badge>
          )}
        </div>
        <LevelBadge level={level} className="self-start" />
        <p className={cn('text-sm', load.over ? 'text-danger' : 'text-fg-muted')}>
          {tx.load(t.myDay.duration(load.minutes), t.myDay.duration(scheduled))}
        </p>
        <div
          role="progressbar"
          aria-label={tx.loadLabel(member.name)}
          aria-valuemin={0}
          aria-valuemax={scheduled}
          aria-valuenow={load.minutes}
          data-over={load.over}
          className="h-2 overflow-hidden rounded-full bg-surface-2"
        >
          <div
            className={cn('h-full rounded-full', load.over ? 'bg-danger' : 'bg-primary')}
            style={{ width: `${width}%` }}
          />
        </div>
        <p className="text-sm text-fg-muted">{tx.donePercent(dayProgress(tasks).percent)}</p>
      </CardHeader>
      <CardBody className="min-h-0 flex-1 overflow-y-auto">
        {tasks.length === 0 ? (
          <p className="rounded-md border border-dashed border-border p-4 text-center text-sm text-fg-muted">
            {tx.memberEmpty}
          </p>
        ) : (
          <ul aria-label={member.name} className="flex flex-col gap-2">
            {groupMemberTasks(tasks).map((copies) => (
              <TaskGroupCard
                key={copies[0]!.id}
                date={date}
                copies={copies}
                members={members}
                member={member}
                onDrop={(e) => onDrop(e, copies[0]!.id)}
              />
            ))}
          </ul>
        )}
      </CardBody>
    </div>
  );
}
