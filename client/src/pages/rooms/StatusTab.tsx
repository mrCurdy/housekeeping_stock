import { unitsByGroup } from '@app/shared';
import { CircleCheck, Eye, LayoutList } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { Link } from 'react-router';
import { Button, buttonVariants, Card, EmptyState } from '@/components/ui';
import { useI18n } from '@/context/I18nContext';
import { useStock } from '@/context/StockContext';
import { cn } from '@/lib/cn';
import { useIsDesktop } from '@/lib/useIsDesktop';
import { toggleProps } from './LevelFilter';
import { RoomCard } from './RoomCard';
import { RoomMorph } from './RoomMorph';
import { StatusUnitCard } from './StatusUnitCard';
import { statusUnits, type StatusSort } from './statusView';
import { useStatusView } from './useStatusView';

const SORTS = ['status', 'count'] as const satisfies readonly StatusSort[];

/**
 * The Status tab of `/rooms`: one card per unit with the rooms that are not green for it
 * (`statusView.ts`), sorted by status or number of rooms, optionally one unit group; "Show green"
 * (off by default) adds the green rooms and units. A room chip
 * opens that room's card (only that unit's group unfolded), where the status is changed: from `lg` up right of the units (as on
 * Inspection), below that above them.
 */
export function StatusTab({
  onOpenRoom,
}: {
  /** the number of the room whose card is open, for the page title */
  onOpenRoom: (number: string | null) => void;
}) {
  const { data } = useStock();
  const { t } = useI18n();
  const tx = t.rooms;
  const id = useId();
  const groups = unitsByGroup(data)
    .filter((g) => g.units.length > 0)
    .map((g) => g.group);
  const [view, setView] = useStatusView(groups.map((g) => g.id));
  // The pressed chip. A new object on every press, so the same chip scrolls to the card again.
  const [pressed, setPressed] = useState<{ roomId: string; unitId: string } | null>(null);
  const desktop = useIsDesktop();
  const cardRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // on desktop the card is sticky; jsdom has no scrollIntoView
    if (pressed && !desktop) cardRef.current?.scrollIntoView?.({ block: 'nearest' });
  }, [pressed]); // eslint-disable-line react-hooks/exhaustive-deps
  const openRoom = data.rooms.find((r) => r.id === pressed?.roomId);
  // without units there are no chips and no card
  const openNumber = data.roomUnits.length > 0 ? (openRoom?.number ?? null) : null;
  useEffect(() => {
    onOpenRoom(openNumber);
    return () => onOpenRoom(null);
  }, [openNumber, onOpenRoom]);

  if (data.roomUnits.length === 0) {
    return (
      <Card>
        <EmptyState
          icon={<LayoutList />}
          title={tx.noUnits}
          description={tx.noUnitsHint}
          action={
            <Link to="/settings" className={buttonVariants({ variant: 'outline' })}>
              {tx.openSettings}
            </Link>
          }
        />
      </Card>
    );
  }

  const units = statusUnits(data, view);
  const list =
    units.length === 0 ? (
      <Card>
        <EmptyState
          icon={<CircleCheck />}
          title={tx.statusView.nothing}
          action={
            view.group !== null && (
              <Button variant="outline" onClick={() => setView({ group: null })}>
                {tx.filter.showAll}
              </Button>
            )
          }
        />
      </Card>
    ) : (
      <div
        className={cn(
          'grid grid-cols-1 items-start gap-4',
          !openRoom
            ? 'sm:grid-cols-2 xl:grid-cols-3'
            : 'sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2',
        )}
      >
        {units.map((item) => (
          <StatusUnitCard
            key={item.unit.id}
            item={item}
            selected={openRoom && pressed?.unitId === item.unit.id ? openRoom.id : undefined}
            onOpen={(roomId, unitId) => setPressed({ roomId, unitId })}
          />
        ))}
      </div>
    );
  // keyed, so switching between the two orders never remounts the card
  const card = openRoom && (
    // `main` scrolls under the header: on desktop the card stays in view and scrolls on its own
    <div
      key="card"
      ref={cardRef}
      className={cn(
        'min-w-0',
        desktop && 'sticky top-6 max-h-[calc(100dvh-5.5rem)] overflow-y-auto scrollbar-thin',
      )}
    >
      {/* keyed by unit too: another chip re-folds the groups to its unit's one */}
      <RoomCard
        key={`${openRoom.id}:${pressed!.unitId}`}
        room={openRoom}
        focusUnitId={pressed!.unitId}
        showGreen={view.showGreen}
        onClose={() => setPressed(null)}
      />
    </div>
  );
  const column = (
    <div key="units" className="min-w-0">
      {list}
    </div>
  );

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <div
          role="group"
          aria-labelledby={`${id}-sort`}
          className="flex flex-wrap items-center gap-2"
        >
          <span id={`${id}-sort`} className="text-sm text-fg-muted">
            {tx.filter.sort}
          </span>
          {SORTS.map((sort) => (
            <Button
              key={sort}
              {...toggleProps(view.sort === sort)}
              onClick={() => setView({ sort })}
            >
              {tx.statusView[sort]}
            </Button>
          ))}
        </div>

        {groups.length > 1 && (
          <div
            role="group"
            aria-labelledby={`${id}-group`}
            className="flex flex-wrap items-center gap-2"
          >
            <span id={`${id}-group`} className="text-sm text-fg-muted">
              {tx.statusView.group}
            </span>
            <Button {...toggleProps(view.group === null)} onClick={() => setView({ group: null })}>
              {tx.filter.all}
            </Button>
            {groups.map((group) => (
              <Button
                key={group.id}
                {...toggleProps(view.group === group.id)}
                onClick={() => setView({ group: group.id })}
              >
                {group.name || t.settings.rooms.defaultGroup}
              </Button>
            ))}
          </div>
        )}

        <Button
          {...toggleProps(view.showGreen)}
          leftIcon={<Eye className="h-4 w-4" />}
          onClick={() => setView({ showGreen: !view.showGreen })}
        >
          {tx.filter.showGreen}
        </Button>
      </div>

      <RoomMorph
        open={openRoom ? `${openRoom.id}:${pressed!.unitId}` : null}
        className={cn(
          'grid items-start gap-4',
          openRoom && desktop && 'grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]',
        )}
      >
        {desktop ? [column, card] : [card, column]}
      </RoomMorph>
    </div>
  );
}
