import { addDays, formatDate, latestCleaning, parseDateLocal, type Room } from '@app/shared';
import { Trash2 } from 'lucide-react';
import { useId, useState } from 'react';
import { Button, FormField, Input, Modal } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { useConfirm } from '@/context/ConfirmContext';
import { useToast } from '@/context/ToastContext';
import { useI18n } from '@/context/I18nContext';
import { useStock } from '@/context/StockContext';
import { CleaningHistory } from '../rooms/CleaningHistory';
import { cleaningText } from '../rooms/roomText';
import { cleaningDays } from '../rooms/roomView';
import { WhoDialog } from '../rooms/WhoDialog';
import { RoomNotes } from './RoomNotes';

/**
 * A tapped cleaning tile: the room number and type, its latest general cleaning, the history,
 * "who" (required, remembered per device) and an optional note, saved with the cleaning on its day,
 * or on its own with "Add note" (dated today, no cleaning; the dialog stays open).
 * "Cleaned today" registers a cleaning for today (`markCleaned`), closes and calls `onCleaned` (the
 * page plays the salute). "Choose date" swaps to a date picker (yesterday preset, no future days):
 * "Mark cleaned" registers it (and the note) on that day (the salute only when it is today), Back
 * returns. Cancel changes nothing. The admin can also clear the history (confirmed). Below the buttons: the room's earlier notes (`RoomNotes`).
 */
export function CleaningDialog({
  room,
  today,
  onClose,
  onCleaned,
}: {
  room: Room;
  today: string;
  onClose: () => void;
  onCleaned: () => void;
}) {
  const { data, markCleaned, addRoomNote, clearCleanings } = useStock();
  const { can } = useAuth();
  const confirm = useConfirm();
  const toast = useToast();
  const { t } = useI18n();
  const formId = useId();
  /** The name and note typed before "Choose date": the picker is showing */
  const [pick, setPick] = useState<{ by: string; note: string } | null>(null);
  /** The note typed before "Choose date", shown again after Back */
  const [draftNote, setDraftNote] = useState('');
  const [date, setDate] = useState(() => formatDate(addDays(parseDateLocal(today), -1)));
  const type = data.roomTypes.find((rt) => rt.id === room.type);
  const { days } = cleaningDays(data, room.id, today);

  const done = (by: string, day: string, note: string) => {
    markCleaned(room.id, by, day, note);
    onClose();
    if (day === today) onCleaned();
  };

  const clearHistory = async () => {
    const tx = t.cleaning.history;
    const ok = await confirm({
      title: tx.clearTitle,
      description: tx.clearBody(room.number),
      confirmLabel: tx.confirm,
    });
    if (!ok) return;
    clearCleanings(room.id);
    toast.success(tx.cleared);
  };

  if (pick !== null) {
    const valid = /^\d{4}-\d{2}-\d{2}$/.test(date) && date <= today;
    return (
      <Modal
        open
        onClose={onClose}
        title={t.cleaning.pickTitle(room.number)}
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setPick(null)}>
              {t.cleaning.back}
            </Button>
            <Button type="submit" form={formId} disabled={!valid}>
              {t.cleaning.markCleaned}
            </Button>
          </>
        }
      >
        <form
          id={formId}
          onSubmit={(e) => {
            e.preventDefault();
            if (valid) done(pick.by, date, pick.note);
          }}
        >
          <FormField label={t.cleaning.pickDate}>
            <Input
              type="date"
              value={date}
              max={today}
              onChange={(e) => setDate(e.target.value)}
              autoFocus
            />
          </FormField>
        </form>
      </Modal>
    );
  }

  return (
    <WhoDialog
      title={t.rooms.roomNamed(room.number)}
      description={type?.name}
      confirmLabel={t.cleaning.cleanedToday}
      extraAction={{
        label: t.cleaning.chooseDate,
        onClick: (by, note) => {
          setDraftNote(note);
          setPick({ by, note });
        },
      }}
      noteAction={{
        label: t.cleaning.notes.add,
        onClick: (by, note) => {
          addRoomNote(room.id, by, note);
          setDraftNote('');
          toast.success(t.cleaning.notes.added);
        },
      }}
      defaultNote={draftNote}
      withNote
      notePlaceholder={t.cleaning.notes.placeholder}
      after={<RoomNotes roomId={room.id} />}
      onCancel={onClose}
      onConfirm={(by, note) => done(by, today, note)}
    >
      <div className="flex flex-col gap-1">
        <p className="text-sm font-medium text-fg">
          {cleaningText(days, latestCleaning(data, room.id)?.by ?? '', t.rooms)}
        </p>
        <CleaningHistory roomId={room.id} />
        {can('setup') && latestCleaning(data, room.id) && (
          <Button
            variant="ghost"
            size="sm"
            className="self-start text-danger"
            onClick={clearHistory}
          >
            <Trash2 className="h-4 w-4" />
            {t.cleaning.history.clear}
          </Button>
        )}
      </div>
    </WhoDialog>
  );
}
