import type { Room } from '@app/shared';
import type { ReactNode } from 'react';
import { groupByLevel } from './roomView';
import { ROOM_TILE_GRID } from './tiles';

/**
 * Room tiles in a block per level with a small gap between them; the order inside is the caller's.
 * A container: a card opened in a tile's place is as wide as it (`w-[100cqw]`), not as the tile columns.
 */
export function RoomTiles({
  rooms,
  children,
}: {
  rooms: readonly Room[];
  /** One room's tile (or its open card on a phone), with a `key`. */
  children: (room: Room) => ReactNode;
}) {
  return (
    <div className="@container flex min-w-0 flex-col gap-4">
      {groupByLevel(rooms).map(({ level, rooms }) => (
        <div key={level} data-level={level} className={ROOM_TILE_GRID}>
          {rooms.map(children)}
        </div>
      ))}
    </div>
  );
}
