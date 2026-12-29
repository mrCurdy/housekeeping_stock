import { emptyTeam, dayScore, memberDay, memberLoad, teamLevels, unassigned } from '@app/shared';
import { Users } from 'lucide-react';
import { useState, type DragEvent } from 'react';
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
  const { data, addDayTask, moveDayTask } = useStock();
  const team = data.team ?? emptyTeam();
  const levels = teamLevels(data.settings);
  const tasks = team.days[date] ?? [];
  const columns = team.members.filter(
    (m) =>
      ((team.schedule[m.id]?.[date] ?? 0) > 0 && !m.archived) ||
      tasks.some((x) => x.memberId === m.id),
  );
  const [picked, setPicked] = useState<string>();
  /** The open member tab; a member not shown that day falls back to the first tab. */
  const active = columns.find((m) => m.id === picked) ?? columns[0];
  const targets = columns.filter((m) => !m.archived);
  const scheduled = columns.some((m) => (team.schedule[m.id]?.[date] ?? 0) > 0);

  /** A drop into `memberId`'s list (undefined = the pool), before task `beforeId` if given. */
  const drop = (e: DragEvent, memberId: string | undefined, beforeId?: string) => {
    // #197: an archived member gets nothing (the server refuses it).
    if (team.members.some((m) => m.id === memberId && m.archived)) return;
    const list = tasks.filter((x) => x.memberId === memberId);
    const indexOf = (moving: string[] = []) => {
      if (!beforeId) return undefined;
      const i = list.filter((x) => !moving.includes(x.id)).findIndex((x) => x.id === beforeId);
      return i < 0 ? undefined : i;
    };
    if (e.dataTransfer.types.includes(TEMPLATE_DRAG)) {
      const templateId = e.dataTransfer.getData(TEMPLATE_DRAG);
      if (templateId) void addDayTask(date, templateId, memberId, indexOf());
      return;
    }
    const ids = e.dataTransfer.getData(TASK_DRAG).split(',').filter(Boolean);
    if (!ids.length || (beforeId && ids.includes(beforeId))) return;
    if (indexOf(ids) === undefined) {
      ids.forEach((id) => moveDayTask(date, id, memberId ?? null));
      return;
    }
    // #196: a move only leaves out its own task, so the copies still waiting count too: move the
    // last one first, each before the previous one.
    let order = list.map((x) => x.id);
    let anchor = beforeId!;
    for (const id of [...ids].reverse()) {
      order = order.filter((x) => x !== id);
      const i = order.indexOf(anchor);
      moveDayTask(date, id, memberId ?? null, i);
      order.splice(i, 0, id);
      anchor = id;
    }
  };

  return (
    <>
      <DayColumn
        date={date}
        tasks={unassigned(team, date)}
        all={tasks}
        members={targets}
        everyone={team.members}
        target={active?.archived ? undefined : active}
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
            active={active!.id}
            onPick={setPicked}
          />
        )}
      </div>
    </>
  );
}
