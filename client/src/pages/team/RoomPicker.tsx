import { formatDate } from '@app/shared';
import { Search } from 'lucide-react';
import { useState } from 'react';
import { Button, EmptyState, Input, Modal } from '@/components/ui';
import { useI18n } from '@/context/I18nContext';
import { useStock } from '@/context/StockContext';
import { cn } from '@/lib/cn';
import { DaysSince } from '../cleaning/DaysSince';
import { cleaningText } from '../rooms/roomText';
import { cleaningDays, matchesSearch, sortByLevel } from '../rooms/roomView';

/**
 * Picks a General cleaning card's room: a search by number over the General cleaning page's rooms
 * (level order: number, type, the broom days-since badge as a hint). Rooms already on another
 * cleaning card of `date` are disabled ("on another card"). "Clear room" unsets it.
 */
export function RoomPicker({
  date,
  taskId,
  roomId,
  onClose,
}: {
  date: string;
  taskId: string;
  roomId?: string;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const tx = t.team.cleaningTask;
  const { data, setDayTaskRoom } = useStock();
  const [query, setQuery] = useState('');
  const today = formatDate(new Date());
  const taken = new Set(
    (data.team?.days[date] ?? [])
      .filter((x) => x.id !== taskId && x.kind === 'cleaning' && x.roomId)
      .map((x) => x.roomId!),
  );
  const rooms = sortByLevel(data.rooms).filter((r) => !query.trim() || matchesSearch(r, query));
  const pick = (id: string | null) => {
    setDayTaskRoom(date, taskId, id);
    onClose();
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={tx.chooseRoom}
      size="sm"
      footer={
        <>
          {roomId && (
            <Button variant="ghost" onClick={() => pick(null)}>
              {tx.clearRoom}
            </Button>
          )}
          <Button variant="outline" onClick={onClose}>
            {tx.close}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <Input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={tx.search}
          aria-label={tx.search}
          leftIcon={<Search />}
          maxLength={20}
          autoComplete="off"
          autoFocus
        />
        {rooms.length === 0 ? (
          <EmptyState title={tx.noRooms} />
        ) : (
          <ul className="flex max-h-80 flex-col gap-1 overflow-y-auto scrollbar-thin">
            {rooms.map((r) => {
              const busy = taken.has(r.id);
              const { days, color } = cleaningDays(data, r.id, today);
              const by = data.cleanings[r.id]?.[0]?.by ?? '';
              const type = data.roomTypes.find((x) => x.id === r.type)?.name;
              return (
                <li key={r.id}>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => pick(r.id)}
                    className={cn(
                      'focus-ring flex w-full cursor-pointer items-center gap-3 rounded-md border border-border bg-surface px-3 py-2 text-left hover:bg-surface-2 disabled:cursor-not-allowed disabled:opacity-50',
                      r.id === roomId && 'ring-2 ring-primary',
                    )}
                  >
                    <span className="font-semibold">{r.number}</span>
                    <span className="min-w-0 flex-1 truncate text-sm text-fg-muted">
                      {busy ? tx.onOtherCard : type}
                    </span>
                    <DaysSince days={days} color={color} label={cleaningText(days, by, t.rooms)} />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </Modal>
  );
}
