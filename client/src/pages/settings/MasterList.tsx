import { Trash2 } from 'lucide-react';
import { NAME_MAX } from '@app/shared';
import type { ReactNode } from 'react';
import { AddForm, Button, CommitInput, DragGrip } from '@/components/ui';
import { useI18n } from '@/context/I18nContext';
import { cn } from '@/lib/cn';
import { useDragSort } from '@/lib/useDragSort';
import { useUntranslated } from '@/lib/untranslated';

/** One row of a master list: its id and the name shown (and edited) in the field. */
export interface MasterRow {
  id: string;
  name: string;
  /** No version in the UI language (`localizeNames`): the admin sees it marked. */
  nameMissing?: boolean;
}

/**
 * An ordered list of names (room statuses, room types): rename in place, drag the grip to reorder
 * (`useDragSort`: mouse, touch, or ↑/↓ on the focused grip),
 * remove, and the "new name" line under it. `extra` adds controls before a row's name (the
 * status colour); `removeDisabled` gives the reason a row can't be removed.
 */
export function MasterList({
  title,
  hint,
  rows,
  fieldLabel,
  addPlaceholder,
  addLabel,
  onAdd,
  onRename,
  onMove,
  onRemove,
  extra,
  removeDisabled,
}: {
  title: string;
  hint: string;
  rows: MasterRow[];
  fieldLabel: (name: string) => string;
  addPlaceholder: string;
  addLabel: string;
  onAdd: (name: string) => unknown;
  onRename: (id: string, name: string) => void;
  onMove: (from: number, to: number) => void;
  onRemove: (row: MasterRow) => void;
  extra?: (row: MasterRow) => ReactNode;
  removeDisabled?: string;
}) {
  const { t } = useI18n();
  const tx = t.settings.rooms;
  const untranslated = useUntranslated();
  const sort = useDragSort(rows.length, onMove);
  return (
    <section className="flex min-w-0 flex-col gap-3">
      <div>
        <h4 className="font-semibold">{title}</h4>
        <p className="text-sm text-fg-muted">{hint}</p>
      </div>
      {rows.length === 0 ? (
        <p className="text-sm text-fg-muted">{tx.none}</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {rows.map((row, i) => (
            <li
              key={row.id}
              ref={sort.rowRef(i)}
              style={sort.rowStyle(i)}
              className={cn(
                'flex items-center gap-1 rounded-md bg-surface',
                sort.dragging === i && 'shadow-lg ring-1 ring-border',
              )}
            >
              {rows.length > 1 && (
                <DragGrip
                  title={tx.dragUnit}
                  aria-label={tx.dragUnitNamed(row.name)}
                  dragging={sort.dragging === i}
                  {...sort.handleProps(i)}
                />
              )}
              {extra?.(row)}
              <CommitInput
                value={row.name}
                maxLength={100}
                aria-label={fieldLabel(row.name)}
                title={untranslated(row).title}
                className={cn('min-w-0 flex-1', untranslated(row).className)}
                confirmUnchanged={row.nameMissing}
                onCommit={(text) => {
                  // unchanged but missing in this language: saving it confirms this version
                  if (text.trim() && (text.trim() !== row.name || row.nameMissing)) {
                    onRename(row.id, text.trim());
                  }
                }}
              />
              <Button
                variant="ghost"
                size="icon-sm"
                disabled={!!removeDisabled}
                onClick={() => onRemove(row)}
                aria-label={tx.removeNamed(row.name)}
                title={removeDisabled ?? tx.removeNamed(row.name)}
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </li>
          ))}
        </ul>
      )}
      <AddForm placeholder={addPlaceholder} label={addLabel} maxLength={NAME_MAX} onAdd={onAdd} />
    </section>
  );
}
