import type { RoomColor } from '@app/shared';
import { cn } from '@/lib/cn';
import { ROOM_COLOR_CLASSES } from '@/lib/roomColors';

/** The full-width grid of room tiles, shared by General cleaning and the Inspection grid view. */
export const ROOM_TILE_GRID =
  'grid grid-cols-4 gap-2 xs:grid-cols-5 sm:grid-cols-6 md:grid-cols-8 lg:grid-cols-10 xl:grid-cols-12';

/** A square room tile: border and fill in the status colour, neutral without one. */
export function roomTileClass(color?: RoomColor) {
  const status = color && ROOM_COLOR_CLASSES[color];
  return cn(
    'flex aspect-square min-w-0 cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border-2 bg-surface p-1.5 text-center shadow-card transition-colors hover:bg-surface-2 focus-ring',
    status
      ? [status.border, status.tint, status.auroraSoft, 'aurora:hover:brightness-95']
      : 'border-border aurora:border',
  );
}
