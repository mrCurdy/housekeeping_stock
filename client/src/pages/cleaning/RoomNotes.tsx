import { ROOM_NOTE_MAX } from '@app/shared';
import { Pencil, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Button, Textarea } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { useConfirm } from '@/context/ConfirmContext';
import { useI18n } from '@/context/I18nContext';
import { useStock } from '@/context/StockContext';
import { formatLongDate } from '@/lib/format';

/**
 * A room's notes left with its cleanings, newest first, all of them ("date · who", then the text).
 * Renders nothing without notes. The admin (`setup`) edits one in place (✎, Save / Cancel; saving
 * it blank deletes it) or deletes it (🗑, confirmed). Shown below the cleaning dialog's buttons.
 */
export function RoomNotes({ roomId }: { roomId: string }) {
  const { data, editRoomNote, removeRoomNote } = useStock();
  const { can } = useAuth();
  const { t, locale } = useI18n();
  const tx = t.cleaning.notes;
  const confirm = useConfirm();
  const [editing, setEditing] = useState<{ id: string; text: string } | null>(null);
  const notes = data.roomNotes[roomId] ?? [];
  if (notes.length === 0) return null;
  const admin = can('setup');

  return (
    <section aria-label={tx.title} className="flex flex-col gap-2">
      <h3 className="text-sm font-medium text-fg">{tx.title}</h3>
      <ol className="flex max-h-64 flex-col gap-3 overflow-y-auto scrollbar-thin">
        {notes.map((n) => (
          <li key={n.id} className="flex flex-col gap-1">
            <div className="flex items-center gap-1">
              <span className="flex-1 text-xs text-fg-muted">
                {tx.by(formatLongDate(n.date, locale), n.by)}
              </span>
              {admin && editing?.id !== n.id && (
                <>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={tx.edit}
                    title={tx.edit}
                    onClick={() => setEditing({ id: n.id, text: n.text })}
                  >
                    <Pencil className="h-4 w-4" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={tx.remove}
                    title={tx.remove}
                    onClick={async () => {
                      if (await confirm({ title: tx.removeTitle, confirmLabel: t.common.remove }))
                        removeRoomNote(roomId, n.id);
                    }}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </>
              )}
            </div>
            {editing?.id === n.id ? (
              <div className="flex flex-col gap-2">
                <Textarea
                  aria-label={tx.edit}
                  value={editing.text}
                  onChange={(e) => setEditing({ id: n.id, text: e.target.value })}
                  maxLength={ROOM_NOTE_MAX}
                  rows={3}
                  autoFocus
                />
                <div className="flex justify-end gap-2">
                  <Button variant="ghost" size="sm" onClick={() => setEditing(null)}>
                    {t.common.cancel}
                  </Button>
                  <Button
                    size="sm"
                    onClick={() => {
                      editRoomNote(roomId, n.id, editing.text);
                      setEditing(null);
                    }}
                  >
                    {t.common.save}
                  </Button>
                </div>
              </div>
            ) : (
              <p className="whitespace-pre-line text-sm text-fg">{n.text}</p>
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}
