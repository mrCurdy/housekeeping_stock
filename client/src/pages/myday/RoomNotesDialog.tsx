import { ROOM_NOTE_MAX, type RoomNote } from '@app/shared';
import { useState } from 'react';
import { Button, Modal, Textarea } from '@/components/ui';
import { useI18n } from '@/context/I18nContext';
import { useToast } from '@/context/ToastContext';
import { apiErrorMessage } from '@/lib/api';
import { formatLongDate } from '@/lib/format';

/**
 * After Done on a General cleaning card: "Room 305 cleaned ✓", the room's notes (date · who · text,
 * newest first, in a scroll box) and a note field (≤ ROOM_NOTE_MAX, counter) with "Save note"
 * (`save`; toast "Note saved", the note goes on top, the field clears) and "Close". Closing without
 * a note is fine.
 */
export function RoomNotesDialog({
  number,
  notes: initial,
  save,
  onClose,
}: {
  number: string;
  notes: RoomNote[];
  save: (text: string) => Promise<RoomNote>;
  onClose: () => void;
}) {
  const { t, locale } = useI18n();
  const tx = t.team.cleaningTask;
  const toast = useToast();
  const [notes, setNotes] = useState(initial);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (!text.trim()) return;
    setBusy(true);
    try {
      const note = await save(text.trim());
      setNotes((all) => [note, ...all]);
      setText('');
      toast.success(tx.noteSaved);
    } catch (err) {
      toast.error(t.common.notSaved, apiErrorMessage(err, t));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={tx.cleaned(number)}
      size="sm"
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            {tx.close}
          </Button>
          <Button onClick={() => void submit()} disabled={!text.trim()} loading={busy}>
            {tx.saveNote}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <div className="flex flex-col gap-1">
          <Textarea
            aria-label={tx.note}
            placeholder={tx.note}
            value={text}
            onChange={(e) => setText(e.target.value)}
            maxLength={ROOM_NOTE_MAX}
            rows={3}
          />
          <p className="self-end text-xs text-fg-muted tabular-nums">
            {text.length}/{ROOM_NOTE_MAX}
          </p>
        </div>
        {notes.length > 0 && (
          <section aria-label={t.cleaning.notes.title} className="flex flex-col gap-2">
            <h3 className="text-sm font-medium text-fg">{t.cleaning.notes.title}</h3>
            <ol className="flex max-h-64 flex-col gap-3 overflow-y-auto scrollbar-thin">
              {notes.map((n) => (
                <li key={n.id} className="flex flex-col gap-1">
                  <span className="text-xs text-fg-muted">
                    {t.cleaning.notes.by(formatLongDate(n.date, locale), n.by)}
                  </span>
                  <p className="whitespace-pre-line break-words text-sm text-fg">{n.text}</p>
                </li>
              ))}
            </ol>
          </section>
        )}
      </div>
    </Modal>
  );
}
