import { DoorOpen, LayoutList, SearchX } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { Button, buttonVariants, Card, EmptyState } from '@/components/ui';
import { useI18n } from '@/context/I18nContext';
import { useStock } from '@/context/StockContext';
import { cn } from '@/lib/cn';
import { useIsDesktop } from '@/lib/useIsDesktop';
import { useSplit } from '@/lib/useSplit';
import { RoomCard } from './RoomCard';
import { RoomFilters } from './RoomFilters';
import { RoomMorph } from './RoomMorph';
import { RoomTile } from './RoomTile';
import { RoomTiles } from './RoomTiles';
import { roomLevels, viewRooms } from './roomView';
import { useRoomView } from './useRoomView';

/**
 * The Inspection tab of `/rooms`: one card per hotel room (level by level) with its note and unit
 * statuses, under the search (on the tab row, owned by `Rooms.tsx`) and a filter bar (level, the attention sort, hide-green, full cards or
 * compact tiles; `roomView.ts`). Tiles come in a block per level (`RoomTiles`); from `lg` up there are
 * always tiles. A tile opens its room's card: right of the tiles when both fit (`useSplit`), else in
 * the tile's place. An opened card lists every unit; "Show green" off only filters the
 * full-view list. Rooms are added, and units, statuses, types and thresholds set up, in Settings. General cleanings are
 * on `/cleaning`.
 */
export function Inspection({
  search,
  onSearch,
  onOpenRoom,
}: {
  search: string;
  onSearch: (v: string) => void;
  /** the number of the room whose card is open, for the page title */
  onOpenRoom: (number: string | null) => void;
}) {
  const { data } = useStock();
  const { t } = useI18n();
  const tx = t.rooms;
  const settingsLink = (
    <Link to="/settings" className={buttonVariants({ variant: 'outline' })}>
      {tx.openSettings}
    </Link>
  );
  const levels = roomLevels(data.rooms);
  const [view, setView] = useRoomView(levels);
  const [openId, setOpenId] = useState<string | null>(null);

  const rooms = viewRooms(data, { ...view, search });
  const desktop = useIsDesktop();
  const [ref, split] = useSplit();
  const openRoom = rooms.find((r) => r.id === openId);
  // the open card closes when the filters or search hide it (it stays closed if it comes back)
  if (!openRoom && openId !== null) setOpenId(null);
  const close = () => setOpenId(null);
  const tiles = desktop || view.mode === 'compact';

  // the full cards list has no opened room
  const openNumber = tiles ? (openRoom?.number ?? null) : null;
  useEffect(() => {
    onOpenRoom(openNumber);
    return () => onOpenRoom(null);
  }, [openNumber, onOpenRoom]);

  return (
    <div ref={ref} className="flex flex-col gap-6">
      {data.roomUnits.length === 0 && (
        <Card>
          <EmptyState
            icon={<LayoutList />}
            title={tx.noUnits}
            description={tx.noUnitsHint}
            action={settingsLink}
          />
        </Card>
      )}

      {data.rooms.length > 0 && (
        <RoomFilters
          levels={levels}
          view={view}
          onChange={setView}
          showHideGreen={data.roomUnits.length > 0}
          showShowGreen={data.roomUnits.length > 0 && !desktop && view.mode === 'full'}
          showMode={!desktop}
        />
      )}

      {data.rooms.length === 0 ? (
        <Card>
          <EmptyState
            icon={<DoorOpen />}
            title={tx.empty}
            description={tx.emptyHint}
            action={data.roomUnits.length > 0 && settingsLink}
          />
        </Card>
      ) : rooms.length === 0 ? (
        <Card>
          <EmptyState
            icon={<SearchX />}
            title={tx.filter.noMatch}
            description={tx.filter.noMatchHint}
            action={
              <Button
                variant="outline"
                onClick={() => {
                  setView({ level: null, hideGreen: false });
                  onSearch('');
                }}
              >
                {tx.filter.showAll}
              </Button>
            }
          />
        </Card>
      ) : tiles ? (
        <RoomMorph
          open={openId}
          className={cn(
            'grid items-start gap-4',
            split && openRoom && 'grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]',
          )}
        >
          <RoomTiles rooms={rooms}>
            {(room) =>
              !split && room.id === openId ? (
                <RoomCard
                  key={room.id}
                  room={room}
                  className="col-span-full w-[100cqw] sm:max-w-xl"
                  onClose={close}
                />
              ) : (
                <RoomTile
                  key={room.id}
                  room={room}
                  selected={room.id === openId}
                  onOpen={() => setOpenId(room.id)}
                />
              )
            }
          </RoomTiles>
          {split && openRoom && (
            // `main` scrolls under the header: the card stays in view and scrolls on its own
            <div className="sticky top-6 max-h-[calc(100dvh-5.5rem)] overflow-y-auto scrollbar-thin">
              <RoomCard key={openRoom.id} room={openRoom} onClose={close} />
            </div>
          )}
        </RoomMorph>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {rooms.map((room) => (
            <RoomCard key={room.id} room={room} showGreen={view.showGreen} />
          ))}
        </div>
      )}
    </div>
  );
}
