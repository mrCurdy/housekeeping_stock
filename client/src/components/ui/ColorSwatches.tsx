import { ROOM_COLORS, type RoomColor } from '@app/shared';
import { Ban } from 'lucide-react';
import { cn } from '@/lib/cn';
import { ROOM_COLOR_CLASSES } from '@/lib/roomColors';

export interface ColorSwatchesProps {
  /** Missing = no colour. */
  value?: RoomColor;
  onChange: (color: RoomColor | undefined) => void;
  /** The group's accessible name. */
  label: string;
  /** Each colour's name (e.g. `t.settings.rooms.colors`). */
  names: Record<RoomColor, string>;
  /** The "No colour" swatch's name. */
  noneLabel: string;
  className?: string;
}

/**
 * A row of colour swatches (the `ROOM_COLORS` palette, tokens follow dark mode) with a leading
 * "No colour" swatch; one radio group. Used by the library task editor (#053) and members (#054).
 */
export function ColorSwatches({
  value,
  onChange,
  label,
  names,
  noneLabel,
  className,
}: ColorSwatchesProps) {
  const swatch = (color: RoomColor | undefined, name: string) => {
    const checked = value === color;
    return (
      <button
        key={color ?? 'none'}
        type="button"
        role="radio"
        aria-checked={checked}
        aria-label={name}
        title={name}
        onClick={() => onChange(color)}
        className={cn(
          'focus-ring flex h-7 w-7 cursor-pointer items-center justify-center rounded-full border border-border',
          color ? ROOM_COLOR_CLASSES[color].dot : 'bg-surface text-fg-muted',
          checked && 'ring-2 ring-primary ring-offset-2 ring-offset-surface',
        )}
      >
        {!color && <Ban aria-hidden className="h-4 w-4" />}
      </button>
    );
  };
  return (
    <div role="radiogroup" aria-label={label} className={cn('flex flex-wrap gap-2', className)}>
      {swatch(undefined, noneLabel)}
      {ROOM_COLORS.map((c) => swatch(c, names[c]))}
    </div>
  );
}
