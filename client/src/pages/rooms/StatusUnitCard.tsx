import { roomStatusList, unitStatusOf } from '@app/shared';
import { Check } from 'lucide-react';
import { useState } from 'react';
import { Button, Card, CardTitle, Dropdown } from '@/components/ui';
import { useI18n } from '@/context/I18nContext';
import { useStock } from '@/context/StockContext';
import { cn } from '@/lib/cn';
import { ROOM_COLOR_CLASSES } from '@/lib/roomColors';
import { useUntranslated } from '@/lib/untranslated';
import { statusName } from './roomText';
import type { StatusUnit } from './statusView';

/** The status menu's `min-w-48`, in pixels. */
const MENU_WIDTH = 192;

/** One room as a button tinted by its status; click opens the menu of statuses. */
function RoomChip({
  number,
  label,
  statusId,
  onPick,
}: {
  number: string;
  label: string;
  statusId: string;
  onPick: (statusId: string) => void;
}) {
  const { data } = useStock();
  const { t } = useI18n();
  // the menu opens to the right unless it would leave the screen there
  const [align, setAlign] = useState<'start' | 'end'>('start');
  const statuses = roomStatusList(data);
  const current = statuses.find((s) => s.id === statusId);
  const colors = current && ROOM_COLOR_CLASSES[current.color];

  return (
    <Dropdown
      align={align}
      trigger={({ onClick, ...props }) => (
        <Button
          {...props}
          variant="outline"
          size="sm"
          aria-label={label}
          className={cn('w-full border-l-4', colors?.stripe, colors?.soft)}
          onClick={(e) => {
            const { left } = e.currentTarget.getBoundingClientRect();
            setAlign(left + MENU_WIDTH > window.innerWidth ? 'end' : 'start');
            onClick();
          }}
        >
          {number}
        </Button>
      )}
      items={statuses.map((s) => ({
        label: (
          <>
            <span
              aria-hidden
              className={cn('h-3 w-3 shrink-0 rounded-full', ROOM_COLOR_CLASSES[s.color].dot)}
            />
            <span className="flex-1">{statusName(s, t.rooms.defaultStatus)}</span>
            {s.id === statusId && <Check aria-hidden className="h-4 w-4" />}
          </>
        ),
        disabled: s.id === statusId,
        onSelect: () => onPick(s.id),
      }))}
    />
  );
}

/** One unit: its name, group and a grid with a chip per non-green room. */
export function StatusUnitCard({
  item: { unit, group, rooms },
  onPick,
}: {
  item: StatusUnit;
  onPick: (roomId: string, statusId: string) => void;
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
        <div className="grid grid-cols-[repeat(auto-fill,minmax(4.5rem,1fr))] gap-2 px-5 py-4">
          {rooms.map((room) => (
            <RoomChip
              key={room.id}
              number={room.number}
              label={tx.statusOf(unit.name, room.number)}
              statusId={unitStatusOf(data, room.id, unit.id).status.id}
              onPick={(statusId) => onPick(room.id, statusId)}
            />
          ))}
        </div>
      </Card>
    </article>
  );
}
