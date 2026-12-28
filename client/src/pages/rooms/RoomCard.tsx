import { ROOM_NOTE_MAX, roomStatusList, unitsByGroup, unitStatusOf, type Room } from '@app/shared';
import { ChevronDown, Pencil, Trash2, X } from 'lucide-react';
import { useId, useState } from 'react';
import { Button, Card, CardTitle, CommitTextarea, Input, Select } from '@/components/ui';
import { useConfirm } from '@/context/ConfirmContext';
import { useI18n } from '@/context/I18nContext';
import { useStock } from '@/context/StockContext';
import { cn } from '@/lib/cn';
import { ROOM_COLOR_CLASSES } from '@/lib/roomColors';
import { useUntranslated } from '@/lib/untranslated';
import { roomExists, statusName, typeOptions } from './roomText';
import { WhoDialog } from './WhoDialog';

type Pending = { unitId: string; statusId: string } | null;

/**
 * One room card: number and type (✎ edits them or deletes the card), its note, every master unit
 * with its status (admin only: the `/rooms` page). A status change first asks who did it
 * (`WhoDialog`). General cleanings live on the `/cleaning` page, not here. Opened from a compact tile it
 * gets `onClose` (an ×, and the number as a button, that turn it back into the tile) and a `className` for the grid. With
 * `focusUnitId` it starts with only that unit's group open. Without `showGreen` the green units are
 * left out (and a group with nothing else).
 */
export function RoomCard({
  room,
  onClose,
  className,
  focusUnitId,
  showGreen = true,
}: {
  room: Room;
  onClose?: () => void;
  className?: string;
  focusUnitId?: string;
  showGreen?: boolean;
}) {
  const { data, updateRoom, removeRoom, setUnitStatus } = useStock();
  const { t, locale } = useI18n();
  const untranslated = useUntranslated();
  const tx = t.rooms;
  // The units group by group (a heading per group once there are several)
  const unitGroups = unitsByGroup(data).filter((g) => g.units.length > 0);
  const confirm = useConfirm();
  const [editing, setEditing] = useState(false);
  const [pending, setPending] = useState<Pending>(null);

  // Folded unit groups: the card's own. A fresh card starts with everything open, or with only the
  // group of `focusUnitId` (a single group has no toggle and is always open).
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(() => {
    const focused = unitGroups.find((g) => g.units.some((u) => u.id === focusUnitId));
    return new Set(focused ? unitGroups.filter((g) => g !== focused).map((g) => g.group.id) : []);
  });
  const listId = useId();
  const toggleGroup = (id: string) =>
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  const statuses = roomStatusList(data);
  const statusOptions = statuses.map((s) => ({
    value: s.id,
    label: statusName(s, tx.defaultStatus),
  }));
  const type = data.roomTypes.find((rt) => rt.id === room.type);
  const when = (at: string) =>
    new Date(at).toLocaleString(locale, {
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });

  const remove = async () => {
    if (
      await confirm({
        title: tx.removeTitle(room.number),
        description: tx.removeDescription,
        confirmLabel: t.common.remove,
      })
    ) {
      removeRoom(room.id);
    }
  };

  const pendingUnit = pending && data.roomUnits.find((u) => u.id === pending.unitId);
  const pendingStatus = pending && statuses.find((s) => s.id === pending.statusId);

  return (
    <article aria-label={tx.roomNamed(room.number)} className={cn('min-w-0', className)}>
      <Card data-room-card className="flex h-full flex-col">
        {editing ? (
          <RoomEditor
            room={room}
            onDone={() => setEditing(false)}
            onRemove={() => void remove()}
            onSave={(patch) => {
              if (Object.keys(patch).length) updateRoom(room.id, patch);
              setEditing(false);
            }}
          />
        ) : (
          <div className="flex items-start gap-2 px-5 pt-4">
            <div className="flex min-w-0 flex-1 flex-col">
              <CardTitle className="text-xl break-words">
                {onClose ? (
                  <button
                    type="button"
                    title={tx.filter.closeRoom(room.number)}
                    className="focus-ring w-full cursor-pointer rounded text-left"
                    onClick={onClose}
                  >
                    {room.number}
                  </button>
                ) : (
                  room.number
                )}
              </CardTitle>
              {type && (
                <p
                  title={untranslated(type).title}
                  className={cn('text-sm text-fg-muted', untranslated(type).className)}
                >
                  {type.name}
                </p>
              )}
            </div>
            <Button
              variant="ghost"
              size="icon-sm"
              title={tx.edit(room.number)}
              aria-label={tx.edit(room.number)}
              className="text-fg-muted"
              onClick={() => setEditing(true)}
            >
              <Pencil className="h-4 w-4" />
            </Button>
            {onClose && (
              <Button
                variant="ghost"
                size="icon-sm"
                title={tx.filter.closeRoom(room.number)}
                aria-label={tx.filter.closeRoom(room.number)}
                className="text-fg-muted"
                onClick={onClose}
              >
                <X className="h-4 w-4" />
              </Button>
            )}
          </div>
        )}

        <div className="flex flex-1 flex-col gap-3 px-5 py-4">
          <CommitTextarea
            value={room.note ?? ''}
            onCommit={(text) => {
              if (text.trim() !== (room.note ?? '')) updateRoom(room.id, { note: text.trim() });
            }}
            placeholder={tx.notePlaceholder}
            aria-label={tx.noteNamed(room.number)}
            maxLength={ROOM_NOTE_MAX}
            rows={2}
          />

          {unitGroups.map(({ group, units: all }) => {
            const units = showGreen
              ? all
              : all.filter((u) => unitStatusOf(data, room.id, u.id).status.color !== 'green');
            if (units.length === 0) return null;
            const many = unitGroups.length > 1;
            const open = !many || !collapsed.has(group.id);
            const name = group.name || t.settings.rooms.defaultGroup;
            const id = `${listId}-${group.id}`;
            return (
              <section key={group.id} data-flow="" className="flex flex-col gap-2">
                {many && (
                  <h4
                    title={untranslated(group).title}
                    className={cn(
                      'text-xs font-semibold tracking-wide text-fg-muted uppercase',
                      untranslated(group).className,
                    )}
                  >
                    <button
                      type="button"
                      aria-expanded={open}
                      aria-controls={id}
                      aria-label={
                        open ? tx.collapseGroup(name) : `${tx.expandGroup(name)} · ${units.length}`
                      }
                      className="focus-ring flex w-full cursor-pointer items-center gap-1 rounded py-1 text-left uppercase hover:text-fg"
                      onClick={() => toggleGroup(group.id)}
                    >
                      <ChevronDown
                        aria-hidden
                        className={cn(
                          'h-4 w-4 shrink-0 transition-transform',
                          !open && '-rotate-90',
                        )}
                      />
                      <span className="min-w-0 break-words">
                        {name}
                        {!open && ` · ${units.length}`}
                      </span>
                    </button>
                  </h4>
                )}
                <ul id={id} hidden={!open} data-flow="fold" className="flex flex-col gap-2">
                  {units.map((unit) => {
                    const { status, entry } = unitStatusOf(data, room.id, unit.id);
                    const colors = ROOM_COLOR_CLASSES[status.color];
                    return (
                      <li
                        key={unit.id}
                        className={cn('rounded-md px-3 py-2', colors.soft, colors.tint)}
                      >
                        {/* the name keeps its longest word; without room for it the select goes below */}
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            title={untranslated(unit).title}
                            className={cn(
                              'max-w-full flex-1 text-sm font-medium break-words',
                              untranslated(unit).className,
                            )}
                          >
                            {unit.name}
                          </span>
                          <Select
                            value={status.id}
                            onChange={(e) =>
                              setPending({ unitId: unit.id, statusId: e.target.value })
                            }
                            options={statusOptions}
                            aria-label={tx.statusOf(unit.name, room.number)}
                            className="ml-auto w-40 shrink-0"
                          />
                        </div>
                        {entry?.note && (
                          <p className="mt-1 text-sm whitespace-pre-wrap">{entry.note}</p>
                        )}
                        {entry && (
                          <p className="mt-0.5 text-xs text-fg-muted">
                            {tx.setBy(entry.by, when(entry.at))}
                          </p>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </section>
            );
          })}
        </div>
      </Card>

      {pending && pendingUnit && pendingStatus && (
        <WhoDialog
          title={tx.who.statusTitle(pendingUnit.name, statusName(pendingStatus, tx.defaultStatus))}
          withNote
          onCancel={() => setPending(null)}
          onConfirm={(by, note) => {
            setUnitStatus(room.id, pending.unitId, {
              status: pending.statusId,
              by,
              ...(note && { note }),
            });
            setPending(null);
          }}
        />
      )}
    </article>
  );
}

/** The card header in edit mode: number, type, delete (confirmed), Cancel / Save. */
function RoomEditor({
  room,
  onDone,
  onRemove,
  onSave,
}: {
  room: Room;
  onDone: () => void;
  onRemove: () => void;
  onSave: (patch: { number?: string; type?: string }) => void;
}) {
  const { data } = useStock();
  const { t } = useI18n();
  const tx = t.rooms;
  // #199: the room as the editor opened it; only differences from it are saved
  const [opened] = useState(room);
  const [number, setNumber] = useState(opened.number);
  const [type, setType] = useState(opened.type ?? '');
  const [error, setError] = useState<string | null>(null);

  return (
    <form
      className="flex flex-col gap-2 px-5 pt-4"
      onSubmit={(e) => {
        e.preventDefault();
        const trimmed = number.trim();
        if (!trimmed) return;
        const renamed = trimmed !== opened.number;
        if (renamed && roomExists(data.rooms, trimmed, room.id)) {
          return setError(tx.exists(trimmed));
        }
        onSave({
          ...(renamed && { number: trimmed }),
          ...(type !== (opened.type ?? '') && { type }),
        });
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape') onDone();
      }}
    >
      <Input
        value={number}
        onChange={(e) => {
          setNumber(e.target.value);
          setError(null);
        }}
        aria-label={tx.number}
        maxLength={20}
        invalid={!!error}
        className="font-medium"
        autoFocus
      />
      {error && <p className="text-xs text-danger">{error}</p>}
      {data.roomTypes.length > 0 && (
        <Select
          value={type}
          onChange={(e) => setType(e.target.value)}
          options={typeOptions(data.roomTypes, tx.noType)}
          aria-label={tx.type}
        />
      )}
      <div className="flex items-center gap-1">
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          title={tx.remove(room.number)}
          aria-label={tx.remove(room.number)}
          className="mr-auto text-fg-muted hover:text-danger"
          onClick={onRemove}
        >
          <Trash2 className="h-4 w-4" />
        </Button>
        <Button type="button" variant="ghost" size="sm" onClick={onDone}>
          {t.common.cancel}
        </Button>
        <Button type="submit" size="sm">
          {t.common.save}
        </Button>
      </div>
    </form>
  );
}
