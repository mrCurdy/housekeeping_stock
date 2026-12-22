import { type DayScore, type MonthScore, nextLevel, type TeamLevels } from '@app/shared';
import { Star } from 'lucide-react';
import type { Ref } from 'react';
import { LEVEL_TONES, LevelBadge } from '@/components/ui';
import { useI18n } from '@/context/I18nContext';
import { cn } from '@/lib/cn';
import { useCountUp } from '@/lib/motion';
import { BADGE_PULSE_MS, COUNT_UP_MS } from './motionTiming';

/**
 * The score strip at the top of My day: the month's points (counting up over `COUNT_UP_MS`, growing
 * and turning primary while they rise; down plainly) and ⭐ stars, then today's level badge, today's %
 * and the next level's threshold. `inFlight` stars are still flying here (not counted yet); each
 * landing bumps `pop`, which pops the ⭐ total. `starRef` is the flights' target. `badgeRef` is where
 * the level-up badge flies to; until it lands `level` keeps the old level on the badge. Each bump of
 * `pulse` makes the badge beat once; `highlight` (reduced motion) rings it without moving.
 */
export function ScoreStrip({
  today,
  month,
  levels,
  inFlight = 0,
  pop = 0,
  starRef,
  pulse = 0,
  badgeRef,
  level = today.level,
  highlight = false,
}: {
  today: DayScore;
  month: MonthScore;
  levels: TeamLevels;
  inFlight?: number;
  pop?: number;
  starRef?: Ref<SVGSVGElement>;
  pulse?: number;
  badgeRef?: Ref<HTMLSpanElement>;
  level?: DayScore['level'];
  highlight?: boolean;
}) {
  const { t } = useI18n();
  const tx = t.myDay;
  const points = useCountUp(month.points, COUNT_UP_MS);
  const rising = points < month.points;
  const next = nextLevel(today.level, levels);
  const stars = Math.max(0, month.stars - inFlight);
  return (
    <section
      aria-label={tx.month}
      className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-lg border border-border bg-primary-soft px-4 py-3 text-sm"
    >
      <span className="inline-flex items-baseline gap-1 text-lg font-semibold">
        <span
          data-testid="points-number"
          data-counting={rising || undefined}
          style={{ minWidth: `${String(month.points).length}ch` }}
          className={cn(
            'relative inline-block origin-left rounded-full text-right tabular-nums transition-[transform,color,background-color,box-shadow] duration-300',
            rising
              ? 'z-10 scale-[1.3] text-primary points-glow'
              : 'bg-transparent text-fg shadow-[0_0_0_6px_transparent,0_0_18px_6px_transparent]',
          )}
        >
          {points}
        </span>
        <span data-testid="points-word">{tx.pointsWord(month.points)}</span>
      </span>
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
      <span
        key={pulse}
        ref={badgeRef}
        className={cn(
          'inline-flex rounded-full',
          pulse > 0 && ['motion-safe:animate-level-pulse', LEVEL_TONES[level]],
          highlight && [
            'ring-2 ring-offset-2 ring-offset-primary-soft ring-current',
            LEVEL_TONES[level],
          ],
        )}
        style={pulse > 0 ? { animationDuration: `${BADGE_PULSE_MS}ms` } : undefined}
      >
        <LevelBadge level={level} />
      </span>
      <span className="text-fg-muted">{tx.todayPercent(Math.round(today.ratio * 100))}</span>
      {next && <span className="text-fg-muted">{tx.nextLevel(next.percent)}</span>}
    </section>
  );
}
