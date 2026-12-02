import type { MonthScore } from '@app/shared';
import { Star } from 'lucide-react';
import { useI18n } from '@/context/I18nContext';

/** The member's month at the top of My day: points, ⭐ stars, level and the month %. */
export function ScoreStrip({ month }: { month: MonthScore }) {
  const { t } = useI18n();
  const tx = t.myDay;
  return (
    <section
      aria-label={tx.month}
      className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-lg border border-border bg-primary-soft px-4 py-3 text-sm"
    >
      <span className="text-lg font-semibold text-primary">{tx.points(month.points)}</span>
      <span
        role="img"
        aria-label={tx.stars(month.stars)}
        title={tx.stars(month.stars)}
        className="flex items-center gap-1 font-medium"
      >
        <Star className="h-4 w-4 fill-warning text-warning" aria-hidden />
        {month.stars}
      </span>
      <span className="font-medium">{tx.levels[month.level]}</span>
      <span className="text-fg-muted">{tx.monthPercent(Math.round(month.ratio * 100))}</span>
    </section>
  );
}
