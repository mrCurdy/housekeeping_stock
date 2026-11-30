import { ROOM_NOTE_MAX } from '@app/shared';
import { useId, useState, type ReactNode } from 'react';
import { Button, FormField, Input, Modal, Textarea } from '@/components/ui';
import { useI18n } from '@/context/I18nContext';

const NAME_KEY = 'rooms.who';

/** The last name typed on this device (a convenience: storage may be blocked). */
function lastName(): string {
  try {
    return localStorage.getItem(NAME_KEY) ?? '';
  } catch {
    return '';
  }
}

function rememberName(name: string) {
  try {
    localStorage.setItem(NAME_KEY, name);
  } catch {
    // Private mode or blocked storage: the next dialog starts empty
  }
}

/**
 * "Who did it" before a room change: a required name (prefilled with the last one typed on this
 * device) and, with `withNote`, an optional note. Cancel changes nothing. `children` show above the
 * name (the cleaning dialog's latest cleaning and history); `confirmLabel` replaces "Confirm".
 * `extraAction` adds a secondary button left of the confirm one (the cleaning dialog's "Choose
 * date"): it also needs the name and remembers it, and gets the note. With it, Cancel hides on
 * phones (the × closes) so both actions share one row. `after` shows below the buttons (the
 * cleaning dialog's note history); `notePlaceholder` replaces the unit-status one. `noteAction`
 * adds a button under the note that saves it on its own (needs the name and a note), then clears it.
 */
export function WhoDialog({
  title,
  description,
  confirmLabel,
  extraAction,
  noteAction,
  withNote = false,
  notePlaceholder,
  defaultNote = '',
  children,
  after,
  onCancel,
  onConfirm,
}: {
  title: string;
  description?: string;
  confirmLabel?: string;
  extraAction?: { label: string; onClick: (by: string, note: string) => void };
  noteAction?: { label: string; onClick: (by: string, note: string) => void };
  withNote?: boolean;
  notePlaceholder?: string;
  /** The note to start with (the cleaning dialog's, kept across its date picker) */
  defaultNote?: string;
  children?: ReactNode;
  after?: ReactNode;
  onCancel: () => void;
  onConfirm: (by: string, note: string) => void;
}) {
  const { t } = useI18n();
  const tx = t.rooms.who;
  const formId = useId();
  const [name, setName] = useState(lastName);
  const [note, setNote] = useState(defaultNote);
  const by = name.trim();

  return (
    <Modal
      open
      onClose={onCancel}
      title={title}
      description={description}
      size="sm"
      after={after}
      footer={
        <>
          <Button
            variant="ghost"
            onClick={onCancel}
            className={extraAction ? 'hidden sm:inline-flex' : undefined}
          >
            {t.common.cancel}
          </Button>
          {extraAction && (
            <Button
              variant="secondary"
              className="flex-1 sm:flex-none"
              disabled={!by}
              onClick={() => {
                rememberName(by);
                extraAction.onClick(by, note.trim());
              }}
            >
              {extraAction.label}
            </Button>
          )}
          <Button
            type="submit"
            form={formId}
            disabled={!by}
            className={extraAction ? 'flex-1 sm:flex-none' : undefined}
          >
            {confirmLabel ?? t.common.confirm}
          </Button>
        </>
      }
    >
      <form
        id={formId}
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (!by) return;
          rememberName(by);
          onConfirm(by, note.trim());
        }}
      >
        {children}
        <FormField label={tx.name}>
          <Input
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={100}
            autoComplete="name"
            autoFocus
          />
        </FormField>
        {withNote && (
          <div className="flex flex-col gap-2">
            <FormField label={tx.note}>
              <Textarea
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder={notePlaceholder ?? tx.notePlaceholder}
                maxLength={ROOM_NOTE_MAX}
                rows={3}
              />
            </FormField>
            {noteAction && (
              <Button
                variant="outline"
                size="sm"
                className="self-end"
                disabled={!by || !note.trim()}
                onClick={() => {
                  rememberName(by);
                  noteAction.onClick(by, note.trim());
                  setNote('');
                }}
              >
                {noteAction.label}
              </Button>
            )}
          </div>
        )}
      </form>
    </Modal>
  );
}
