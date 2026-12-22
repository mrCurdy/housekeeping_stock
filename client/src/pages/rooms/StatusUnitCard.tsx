import { roomStatusList, unitStatusOf } from '@app/shared';
import { Card, CardTitle, Select } from '@/components/ui';
import { useI18n } from '@/context/I18nContext';
import { useStock } from '@/context/StockContext';
import { cn } from '@/lib/cn';
import { ROOM_COLOR_CLASSES } from '@/lib/roomColors';
import { useUntranslated } from '@/lib/untranslated';
import { statusName } from './roomText';
import type { StatusUnit } from './statusView';

/** One unit: its name, group and a row per non-green room with that room's status selector. */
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
  const options = roomStatusList(data).map((s) => ({
    value: s.id,
    label: statusName(s, tx.defaultStatus),
  }));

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
        <ul className="flex flex-col gap-2 px-5 py-4">
          {rooms.map((room) => {
            const { status } = unitStatusOf(data, room.id, unit.id);
            const colors = ROOM_COLOR_CLASSES[status.color];
            return (
              <li
                key={room.id}
                className={cn(
                  'flex items-center gap-2 rounded-md border-l-4 px-3 py-2',
                  colors.border,
                  colors.soft,
                )}
              >
                <span className="min-w-0 flex-1 text-sm font-medium break-words">
                  {room.number}
                </span>
                <Select
                  value={status.id}
                  onChange={(e) => onPick(room.id, e.target.value)}
                  options={options}
                  aria-label={tx.statusOf(unit.name, room.number)}
                  className="w-40 shrink-0"
                />
              </li>
            );
          })}
        </ul>
      </Card>
    </article>
  );
}
