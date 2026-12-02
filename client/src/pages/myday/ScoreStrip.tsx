import { type MonthScore, nextLevel, type TeamLevels } from '@app/shared';
import { Star } from 'lucide-react';
import { LevelBadge } from '@/components/ui';
import { useI18n } from '@/context/I18nContext';
import { useCountUp } from '@/lib/motion';

/**
 * The member's month at the top of My day: points (counting up/down), ⭐ stars, the level badge,
 * the month % and the next level's threshold.
 */
export function ScoreStrip({ month, levels }: { month: MonthScore; levels: TeamLevels }) {
  const { t } = useI18n();
  const tx = t.myDay;
  const points = useCountUp(month.points);
  const next = nextLevel(month.level, levels);
  return (
    <section
      aria-label={tx.month}
      className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-lg border border-border bg-primary-soft px-4 py-3 text-sm"
    >
      <span className="text-lg font-semibold tabular-nums text-primary">{tx.points(points)}</span>
      <span
        role="img"
        aria-label={tx.stars(month.stars)}
        title={tx.stars(month.stars)}
        className="flex items-center gap-1 font-medium"
      >
        <Star className="h-4 w-4 fill-warning text-warning" aria-hidden />
        {month.stars}
      </span>
      <LevelBadge level={month.level} />
      <span className="text-fg-muted">{tx.monthPercent(Math.round(month.ratio * 100))}</span>
      {next && <span className="text-fg-muted">{tx.nextLevel(next.percent)}</span>}
    </section>
  );
}
