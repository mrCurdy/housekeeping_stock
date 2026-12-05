import { formatDate, lastDone, lastDoneLevel } from '@app/shared';
import { History } from 'lucide-react';
import { useI18n } from '@/context/I18nContext';
import { useStock } from '@/context/StockContext';
import { DaysSince } from '../cleaning/DaysSince';

/**
 * #069: the last-done badge of a tracked library task (`everyDays` set): days since its latest
 * done copy (real today, like General cleaning), coloured by `lastDoneLevel`, with who did it
 * (archived members too) in the tooltip. Nothing for an untracked task.
 */
export function LastDone({ templateId }: { templateId?: string }) {
  const { t } = useI18n();
  const { data } = useStock();
  const team = data.team;
  const template = templateId ? team?.templates.find((x) => x.id === templateId) : undefined;
  if (!team || !template?.everyDays) return null;
  const today = formatDate(new Date());
  const last = lastDone(team, template.id, today);
  const { days, color } = lastDoneLevel(last?.date, today, template.everyDays);
  const by = team.members.find((m) => m.id === last?.memberId)?.name;
  const tx = t.team.library;
  const label =
    days === null ? tx.neverDone : days <= 0 ? tx.doneToday(by) : tx.doneDaysAgo(days, by);
  return <DaysSince days={days} color={color} label={label} icon={History} className="mt-1" />;
}
