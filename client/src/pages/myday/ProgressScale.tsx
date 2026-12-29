import type { DayProgress } from '@app/shared';
import { ProgressBar } from '@/components/ui';
import { useI18n } from '@/context/I18nContext';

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
      <ProgressBar
        percent={percent}
        size="lg"
        role="progressbar"
        aria-label={tx.progress}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
      >
        {percent > 0 && (
          <span
            key={percent}
            aria-hidden
            className="absolute inset-0 hidden bg-linear-to-r from-transparent via-surface/60 to-transparent motion-safe:block motion-safe:animate-shine"
            style={{ transform: 'translateX(100%)' }}
          />
        )}
      </ProgressBar>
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
