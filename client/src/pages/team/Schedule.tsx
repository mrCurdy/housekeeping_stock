import { formatDate, todayLocal } from '@app/shared';
import { CalendarDays, CalendarPlus, ChevronLeft, ChevronRight } from 'lucide-react';
import { useState } from 'react';
import {
  Button,
  Card,
  CardBody,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
  PageTurn,
  SideScroll,
  TurnText,
} from '@/components/ui';
import { useConfirm } from '@/context/ConfirmContext';
import { useSelectedDate } from '@/context/DateContext';
import { useI18n } from '@/context/I18nContext';
import { useStock } from '@/context/StockContext';
import { hoursText, ScheduleCell } from './ScheduleCell';

interface Day {
  n: number;
  date: string;
  letter: string;
  weekend: boolean;
}

/** The days of a month ('YYYY-MM'), with the weekday's first letter in the UI language. */
function monthDays(month: string, locale: string): Day[] {
  const [y, m] = month.split('-').map(Number) as [number, number];
  const count = new Date(y, m, 0).getDate();
  return Array.from({ length: count }, (_, i) => {
    const d = new Date(y, m - 1, i + 1);
    return {
      n: i + 1,
      date: formatDate(d),
      letter: d.toLocaleDateString(locale, { weekday: 'narrow' }),
      weekend: d.getDay() === 0 || d.getDay() === 6,
    };
  });
}

const shiftMonth = (month: string, n: number) => {
  const [y, m] = month.split('-').map(Number) as [number, number];
  return formatDate(new Date(y, m - 1 + n, 1)).slice(0, 7);
};

/**
 * The Schedule tab: one month, a row per active member, a column per day. Empty = off; a click
 * gives 8 h, a filled day opens a small hours field. Row totals and a per-day head count.
 */
export function Schedule() {
  const { t, locale } = useI18n();
  const tx = t.team.schedule;
  const { data, setHours } = useStock();
  const confirm = useConfirm();
  const { date } = useSelectedDate();
  const [month, setMonth] = useState(() => date.slice(0, 7));
  const today = formatDate(todayLocal());

  const members = (data.team?.members ?? []).filter((m) => !m.archived);
  const schedule = data.team?.schedule ?? {};
  const days = monthDays(month, locale);
  const [y, m] = month.split('-').map(Number) as [number, number];
  const title = new Date(y, m - 1, 1).toLocaleDateString(locale, {
    month: 'long',
    year: 'numeric',
  });

  const fill = async (id: string, name: string) => {
    const ok = await confirm({
      title: tx.fillTitle(name),
      description: tx.fillDescription,
      confirmLabel: tx.fillConfirm,
      danger: false,
    });
    if (!ok) return;
    for (const d of days) if (!d.weekend && schedule[id]?.[d.date] !== 8) setHours(id, d.date, 8);
  };

  return (
    <Card>
      <CardHeader className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <CardTitle>{tx.title}</CardTitle>
          <CardDescription>{tx.description}</CardDescription>
        </div>
        <div className="flex items-center gap-1">
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={tx.prevMonth}
            title={tx.prevMonth}
            onClick={() => setMonth(shiftMonth(month, -1))}
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <span className="min-w-36 text-center font-medium capitalize">
            <TurnText at={month}>{title}</TurnText>
          </span>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={tx.nextMonth}
            title={tx.nextMonth}
            onClick={() => setMonth(shiftMonth(month, 1))}
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      </CardHeader>
      <CardBody>
        {members.length === 0 ? (
          <EmptyState icon={<CalendarDays />} title={tx.empty} />
        ) : (
          <PageTurn at={month}>
            <SideScroll>
              <table aria-label={tx.title} className="border-collapse text-sm">
                <thead>
                  <tr className="border-b border-border">
                    <th className="sticky left-0 z-10 bg-surface px-3 text-left text-xs font-medium text-fg-muted">
                      {tx.member}
                    </th>
                    {days.map((d) => (
                      <th
                        key={d.date}
                        scope="col"
                        className={
                          d.weekend
                            ? 'bg-surface-2 px-1 text-xs font-medium text-fg-muted'
                            : 'px-1 text-xs font-medium text-fg-muted'
                        }
                      >
                        <div>{d.n}</div>
                        <div className="font-normal">{d.letter}</div>
                      </th>
                    ))}
                    <th className="px-3 text-right text-xs font-medium text-fg-muted">
                      {tx.total}
                    </th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {members.map((mem) => {
                    const own = schedule[mem.id] ?? {};
                    const total = days.reduce((sum, d) => sum + (own[d.date] ?? 0), 0);
                    return (
                      <tr key={mem.id} className="border-b border-border">
                        <th
                          scope="row"
                          className="sticky left-0 z-10 max-w-40 truncate bg-surface px-3 text-left font-medium text-fg"
                        >
                          {mem.name}
                        </th>
                        {days.map((d) => (
                          <ScheduleCell
                            key={d.date}
                            name={mem.name}
                            day={d.n}
                            hours={own[d.date]}
                            weekend={d.weekend}
                            today={d.date === today}
                            onChange={(h) => setHours(mem.id, d.date, h)}
                          />
                        ))}
                        <td
                          aria-label={tx.totalHours}
                          className="border-l border-border px-3 text-right font-medium tabular-nums"
                        >
                          {hoursText(total, locale)}
                        </td>
                        <td className="px-1">
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            aria-label={tx.fill}
                            title={tx.fill}
                            onClick={() => void fill(mem.id, mem.name)}
                          >
                            <CalendarPlus className="h-4 w-4" />
                          </Button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr>
                    <th
                      scope="row"
                      className="sticky left-0 z-10 bg-surface px-3 text-left text-xs font-medium text-fg-muted"
                    >
                      {tx.working}
                    </th>
                    {days.map((d) => {
                      const count = members.filter((mem) => schedule[mem.id]?.[d.date]).length;
                      return (
                        <td
                          key={d.date}
                          aria-label={tx.workingOn(d.n)}
                          className="h-8 text-center text-xs text-fg-muted tabular-nums"
                        >
                          {count || ''}
                        </td>
                      );
                    })}
                    <td />
                    <td />
                  </tr>
                </tfoot>
              </table>
            </SideScroll>
          </PageTurn>
        )}
      </CardBody>
    </Card>
  );
}
