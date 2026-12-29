import { roomStatusList, unitStatusOf } from '@app/shared';
import { Button, Card, CardTitle } from '@/components/ui';
import { useI18n } from '@/context/I18nContext';
import { useStock } from '@/context/StockContext';
import { cn } from '@/lib/cn';
import { ROOM_COLOR_CLASSES } from '@/lib/roomColors';
import { useUntranslated } from '@/lib/untranslated';
import type { StatusUnit } from './statusView';

/** One room as a button tinted by its status; click opens its room card, ringed while open. */
function RoomChip({
  door,
  number,
  label,
  statusId,
  selected,
  onOpen,
}: {
  /** Its card's key: the card grows out of this chip (`RoomMorph`). */
  door: string;
  number: string;
  label: string;
  statusId: string;
  selected: boolean;
  onOpen: () => void;
}) {
  const { data } = useStock();
  const current = roomStatusList(data).find((s) => s.id === statusId);
  const colors = current && ROOM_COLOR_CLASSES[current.color];

  return (
    <Button
      variant="outline"
      size="sm"
      data-room-door={door}
      aria-label={label}
      aria-pressed={selected}
      className={cn(
        'max-w-full min-w-13 px-2', // 3 and 4 characters give the same width
        colors && [colors.soft, colors.hoverSoft, colors.tint, colors.text, 'hover:brightness-95'],
        selected && 'ring-2 ring-primary',
      )}
      onClick={onOpen}
    >
      {number}
    </Button>
  );
}

/** One unit: its name, group and a wrapping row with a chip per non-green room. */
export function StatusUnitCard({
  item: { unit, group, rooms },
  selected,
  onOpen,
}: {
  item: StatusUnit;
  /** The room whose chip on this card was pressed. */
  selected?: string;
  onOpen: (roomId: string, unitId: string) => void;
}) {
  const { data } = useStock();
  const { t } = useI18n();
  const untranslated = useUntranslated();
  const tx = t.rooms;

  return (
    <article aria-label={unit.name} className="min-w-0">
      <Card className="flex h-full flex-col">
        <div className="px-5 pt-4">
          <p
            title={untranslated(group).title}
            className={cn(
              'text-xs font-semibold tracking-wide text-fg-muted uppercase',
              untranslated(group).className,
            )}
          >
            {group.name || t.settings.rooms.defaultGroup}
          </p>
          <CardTitle
            title={untranslated(unit).title}
            className={cn('break-words', untranslated(unit).className)}
          >
            {unit.name}
          </CardTitle>
        </div>
        <div className="flex flex-wrap gap-2 px-5 py-4">
          {rooms.map((room) => (
            <RoomChip
              key={room.id}
              door={`${room.id}:${unit.id}`}
              number={room.number}
              label={tx.statusOf(unit.name, room.number)}
              statusId={unitStatusOf(data, room.id, unit.id).status.id}
              selected={room.id === selected}
              onOpen={() => onOpen(room.id, unit.id)}
            />
          ))}
        </div>
      </Card>
    </article>
  );
}
