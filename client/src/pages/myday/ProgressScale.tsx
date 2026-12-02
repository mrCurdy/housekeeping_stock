import type { DayProgress } from '@app/shared';
import { useI18n } from '@/context/I18nContext';
import { cn } from '@/lib/cn';

/** The bar's colour steps as it fills: warning → info → primary → success at 100 %. */
const fill = (percent: number) =>
  percent >= 100
    ? 'bg-success'
    : percent >= 67
      ? 'bg-primary'
      : percent >= 34
        ? 'bg-info'
        : 'bg-warning';

/**
 * Today's scale: done time of the total (hours and minutes) and the percent; when all is done, the total time in a
 * softly glowing card. The width glides and a shine runs across it on each move (motion-safe only).
 */
export function ProgressScale({ progress }: { progress: DayProgress }) {
  const { t } = useI18n();
  const tx = t.myDay;
  const { allDone, percent, doneMinutes, totalMinutes } = progress;
  return (
    <div className="flex flex-col gap-2">
      <div
        role="progressbar"
        aria-label={tx.progress}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        className="h-4 overflow-hidden rounded-full bg-surface-2"
      >
        <div
          className={cn(
            'relative h-full overflow-hidden rounded-full motion-safe:transition-[width,background-color] motion-safe:duration-700 motion-safe:ease-out',
            fill(percent),
          )}
          style={{ width: `${percent}%` }}
        >
          {percent > 0 && (
            <span
              key={percent}
              aria-hidden
              className="absolute inset-0 hidden bg-linear-to-r from-transparent via-surface/60 to-transparent motion-safe:block motion-safe:animate-shine"
              style={{ transform: 'translateX(100%)' }}
            />
          )}
        </div>
      </div>
      {allDone ? (
        <p className="rounded-lg border border-success bg-success-soft px-4 py-3 text-center text-base font-semibold text-success motion-safe:animate-glow">
          {tx.allDone(tx.duration(totalMinutes))}
        </p>
      ) : (
        <p className="text-sm font-medium text-fg-muted">
          {tx.progressText(tx.duration(doneMinutes), tx.duration(totalMinutes), percent)}
        </p>
      )}
    </div>
  );
}
