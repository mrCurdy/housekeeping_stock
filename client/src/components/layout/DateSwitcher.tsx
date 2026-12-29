import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button, TurnText } from '@/components/ui';
import { useSelectedDate } from '@/context/DateContext';
import { formatLongDate } from '@/lib/format';
import { useI18n } from '@/context/I18nContext';

/** ‹ date › Today: picks the day every page works on. */
export function DateSwitcher() {
  const { t, locale } = useI18n();
  const { date, today, canPrev, canNext, prevDay, nextDay, goToToday } = useSelectedDate();
  return (
    <div data-morph="bar" data-flow="" className="flex items-center gap-2">
      <Button
        variant="outline"
        size="icon"
        onClick={prevDay}
        disabled={!canPrev}
        aria-label={t.date.prev}
      >
        <ChevronLeft className="h-4 w-4" />
      </Button>
      <div className="min-w-36 text-center text-sm font-semibold">
        <TurnText at={date}>{formatLongDate(date, locale)}</TurnText>
      </div>
      <Button
        variant="outline"
        size="icon"
        onClick={nextDay}
        disabled={!canNext}
        aria-label={t.date.next}
      >
        <ChevronRight className="h-4 w-4" />
      </Button>
      <Button variant="outline" onClick={goToToday} disabled={date === today}>
        {t.common.today}
      </Button>
    </div>
  );
}
