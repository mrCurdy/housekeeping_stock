import { Broom, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/cn';
import { ROOM_COLOR_CLASSES } from '@/lib/roomColors';

/**
 * The General cleaning page's broom badge: a broom and the days since a room's latest general
 * cleaning (`0` today, "—" never), the days coloured by the thresholds (`cleaningLevel`). `label`
 * says it in words (`cleaningText`) for screen readers and the tooltip.
 */
export function DaysSince({
  days,
  color,
  label,
  icon: Icon = Broom,
  className,
}: {
  days: number | null;
  color: 'green' | 'yellow' | 'red';
  label: string;
  /** The badge's icon: the broom by default; tracked library tasks (#069) use a history clock. */
  icon?: LucideIcon;
  className?: string;
}) {
  return (
    <span
      title={label}
      className={cn('inline-flex items-center gap-1 text-sm font-semibold tabular-nums', className)}
    >
      <Icon aria-hidden className="h-4 w-4 text-fg-muted" />
      <span aria-hidden className={ROOM_COLOR_CLASSES[color].text}>
        {days ?? '—'}
      </span>
      <span className="sr-only">{label}</span>
    </span>
  );
}
