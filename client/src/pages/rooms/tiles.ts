import type { RoomColor } from '@app/shared';
import { cn } from '@/lib/cn';
import { ROOM_COLOR_CLASSES } from '@/lib/roomColors';

/** A block of room tiles (`RoomTiles`): always 72 px, a wider screen only fits more of them in a row. */
export const ROOM_TILE_GRID = 'grid grid-cols-[repeat(auto-fill,4.5rem)] gap-2';

/** A square room tile: border and fill in the status colour, neutral without one. */
export function roomTileClass(color?: RoomColor) {
  const status = color && ROOM_COLOR_CLASSES[color];
  return cn(
    'flex aspect-square min-w-0 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-lg border bg-surface p-1 text-center shadow-card transition focus-ring',
    status ? [status.tint, status.soft, 'hover:brightness-95'] : 'border-border hover:bg-surface-2',
  );
}
