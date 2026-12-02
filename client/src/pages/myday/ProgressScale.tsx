import type { DayProgress } from '@app/shared';
import { useI18n } from '@/context/I18nContext';
import { cn } from '@/lib/cn';

/** Today's scale: done minutes of the total and the percent; when all is done, the total time. */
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
            'h-full rounded-full transition-[width] duration-500',
            allDone ? 'bg-success' : 'bg-primary',
          )}
          style={{ width: `${percent}%` }}
        />
      </div>
      <p className={cn('text-sm font-medium', allDone ? 'text-success' : 'text-fg-muted')}>
        {allDone
          ? tx.allDone(tx.duration(totalMinutes))
          : tx.progressText(doneMinutes, totalMinutes, percent)}
      </p>
    </div>
  );
}
