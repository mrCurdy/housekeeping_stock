import {
  emptyTeam,
  formatDate,
  memberDay,
  memberLoad,
  monthScore,
  teamLevels,
  todayLocal,
  unassigned,
} from '@app/shared';
import { Users } from 'lucide-react';
import type { DragEvent } from 'react';
import { Link } from 'react-router';
import { Card, CardBody, EmptyState } from '@/components/ui';
import { useSelectedDate } from '@/context/DateContext';
import { useI18n } from '@/context/I18nContext';
import { useStock } from '@/context/StockContext';
import { DayColumn } from './DayColumn';
import { TEMPLATE_DRAG } from './Library';
import { MemberColumn } from './MemberColumn';
import { TASK_DRAG } from './TaskCard';

/**
 * The Plan tab's day pool and member columns for the selected day. A library card dropped
 * anywhere is copied there (POST); a day task is moved (assign, move, unassign, reorder).
 * Columns: every non-archived member scheduled that day, plus anyone with tasks but no hours.
 */
export function Board() {
  const { t } = useI18n();
  const tx = t.team.plan;
  const { date } = useSelectedDate();
  const { data, addDayTask, moveDayTask } = useStock();
  const team = data.team ?? emptyTeam();
  const levels = teamLevels(data.settings);
  const realToday = formatDate(todayLocal());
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
        members={targets}
        onDrop={(e, before) => drop(e, undefined, before)}
      />
      <div className="flex min-w-0 flex-col gap-4">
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
          <div aria-label={tx.members} className="flex gap-4 overflow-x-auto pb-2">
            {columns.map((m) => (
              <MemberColumn
                key={m.id}
                date={date}
                member={m}
                tasks={memberDay(team, date, m.id)}
                load={memberLoad(team, date, m.id)}
                level={monthScore(team, m.id, realToday, levels).level}
                members={targets}
                onDrop={(e, before) => drop(e, m.id, before)}
              />
            ))}
          </div>
        )}
      </div>
    </>
  );
}
