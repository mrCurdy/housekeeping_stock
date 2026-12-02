import { type DayScore, type MonthScore, nextLevel, type TeamLevels } from '@app/shared';
import { Star } from 'lucide-react';
import type { Ref } from 'react';
import { LevelBadge } from '@/components/ui';
import { useI18n } from '@/context/I18nContext';
import { cn } from '@/lib/cn';
import { useCountUp } from '@/lib/motion';

/**
 * The score strip at the top of My day: the month's points (counting up/down) and ⭐ stars, then
 * today's level badge, today's % and the next level's threshold. `inFlight` stars are still flying here (not counted
 * yet); each landing bumps `pop`, which pops the ⭐ total. `starRef` is the flights' target.
 */
export function ScoreStrip({
  today,
  month,
  levels,
  inFlight = 0,
  pop = 0,
  starRef,
}: {
  today: DayScore;
  month: MonthScore;
  levels: TeamLevels;
  inFlight?: number;
  pop?: number;
  starRef?: Ref<SVGSVGElement>;
}) {
  const { t } = useI18n();
  const tx = t.myDay;
  const points = useCountUp(month.points);
  const next = nextLevel(today.level, levels);
  const stars = Math.max(0, month.stars - inFlight);
  return (
    <section
      aria-label={tx.month}
      className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-lg border border-border bg-primary-soft px-4 py-3 text-sm"
    >
      <span className="text-lg font-semibold tabular-nums text-primary">{tx.points(points)}</span>
      <span
        role="img"
        aria-label={tx.stars(stars)}
        title={tx.stars(stars)}
        className="flex items-center gap-1 text-lg font-semibold tabular-nums"
      >
        <Star
          key={pop}
          ref={starRef}
          className={cn(
            'h-6 w-6 fill-warning text-warning',
            pop > 0 && 'motion-safe:animate-star-pop',
          )}
          aria-hidden
        />
        {stars}
      </span>
      <LevelBadge level={today.level} />
      <span className="text-fg-muted">{tx.todayPercent(Math.round(today.ratio * 100))}</span>
      {next && <span className="text-fg-muted">{tx.nextLevel(next.percent)}</span>}
    </section>
  );
}
