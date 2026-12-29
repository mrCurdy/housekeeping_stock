import type { ComponentProps } from 'react';
import { cn } from '@/lib/cn';

const TONES = { success: 'bg-success', primary: 'bg-primary', danger: 'bg-danger' };

/** The track and the empty segments of every progress bar: visible on a card in each palette. */
const TRACK = 'bg-border';

/**
 * The app's progress bar (#253). `success` for work done, `primary`/`danger` for a load against its
 * limit. Pass `role="progressbar"` and the aria values where the bar is the only source of the number;
 * `children` draw over the fill.
 */
export function ProgressBar({
  percent,
  tone = 'success',
  size = 'sm',
  className,
  children,
  ...props
}: ComponentProps<'div'> & {
  percent: number;
  tone?: keyof typeof TONES;
  size?: 'sm' | 'lg';
}) {
  return (
    <div
      {...props}
      className={cn(
        'overflow-hidden rounded-full',
        TRACK,
        size === 'lg' ? 'h-3' : 'h-2',
        className,
      )}
    >
      <div
        className={cn(
          'relative h-full overflow-hidden rounded-full motion-safe:transition-[width,background-color] motion-safe:duration-700 motion-safe:ease-out',
          TONES[tone],
        )}
        style={{ width: `${percent}%` }}
      >
        {children}
      </div>
    </div>
  );
}

/** The same bar cut into parts, one per copy of a task (decorative: the count is written beside it). */
export function ProgressSegments({ parts }: { parts: boolean[] }) {
  return (
    <div aria-hidden data-segments className="flex gap-0.5">
      {parts.map((done, i) => (
        <span
          key={i}
          className={cn('h-2 flex-1 rounded-full transition-colors', done ? TONES.success : TRACK)}
        />
      ))}
    </div>
  );
}
