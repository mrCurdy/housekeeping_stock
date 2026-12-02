import {
  emptyTeam,
  dayScore,
  formatDate,
  memberDay,
  memberLoad,
  planFor,
  teamLevels,
  unassigned,
} from '@app/shared';
import { Users } from 'lucide-react';
import { useEffect, useRef, type DragEvent } from 'react';
import { Link } from 'react-router';
import { Card, CardBody, EmptyState } from '@/components/ui';
import { useSelectedDate } from '@/context/DateContext';
import { useI18n } from '@/context/I18nContext';
import { useStock } from '@/context/StockContext';
import { DayColumn } from './DayColumn';
import { TEMPLATE_DRAG } from './Library';
import { MemberTabs } from './MemberTabs';
import { TASK_DRAG } from './TaskCard';

/**
 * The Plan tab's day pool and Employees window (one tab per member) for the selected day. A library
 * card dropped anywhere is copied there (POST); a day task is moved (assign, move, unassign,
 * reorder). Tabs: every non-archived member scheduled that day, plus anyone with tasks but no hours.
 */
export function Board() {
  const { t } = useI18n();
  const tx = t.team.plan;
  const { date } = useSelectedDate();
  const { data, addDayTask, moveDayTask, openDay } = useStock();
  const openRef = useRef(openDay);
  useEffect(() => {
    openRef.current = openDay;
  });
  // A day shown today or later gets filled from the daily plan once (the server ignores refills).
  useEffect(() => {
    if (date >= formatDate(new Date())) void openRef.current(date);
  }, [date]);
  const team = data.team ?? emptyTeam();
  const levels = teamLevels(data.settings);
  const tasks = team.days[date] ?? [];
  const columns = team.members.filter(
    (m) =>
      ((team.schedule[m.id]?.[date] ?? 0) > 0 && !m.archived) ||
      tasks.some((x) => x.memberId === m.id),
  );
  const targets = columns.filter((m) => !m.archived);
  const scheduled = columns.some((m) => (team.schedule[m.id]?.[date] ?? 0) > 0);

  /** A drop into `memberId`'s list (undefined = the pool), before task `beforeId` if given. */
  const drop = (e: DragEvent, memberId: string | undefined, beforeId?: string) => {
    const list = tasks.filter((x) => x.memberId === memberId);
    const indexOf = (moving?: string) => {
      if (!beforeId) return undefined;
      const i = list.filter((x) => x.id !== moving).findIndex((x) => x.id === beforeId);
      return i < 0 ? undefined : i;
    };
    if (e.dataTransfer.types.includes(TEMPLATE_DRAG)) {
      const templateId = e.dataTransfer.getData(TEMPLATE_DRAG);
      if (templateId) void addDayTask(date, templateId, memberId, indexOf());
      return;
    }
    const id = e.dataTransfer.getData(TASK_DRAG);
    if (id && id !== beforeId) moveDayTask(date, id, memberId ?? null, indexOf(id));
  };

  return (
    <>
      <DayColumn
        date={date}
        tasks={unassigned(team, date)}
        all={tasks}
        plan={planFor(team.plans, date)}
        members={targets}
        everyone={team.members}
        onDrop={(e, before) => drop(e, undefined, before)}
      />
      <div className="flex min-h-0 min-w-0 flex-col gap-4">
        {!scheduled && (
          <Card>
            <CardBody>
              <EmptyState
                icon={<Users />}
                title={
                  <>
                    {tx.nobody}{' '}
                    <Link to="/team/schedule" className="text-primary underline">
                      {t.team.tabs.schedule}
                    </Link>
                  </>
                }
              />
            </CardBody>
          </Card>
        )}
        {columns.length > 0 && (
          <MemberTabs
            date={date}
            entries={columns.map((m) => ({
              member: m,
              tasks: memberDay(team, date, m.id),
              load: memberLoad(team, date, m.id),
              level: dayScore(team, m.id, date, levels).level,
            }))}
            members={targets}
            onDrop={drop}
          />
        )}
      </div>
    </>
  );
}
