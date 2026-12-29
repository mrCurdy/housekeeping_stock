import { DAY_TEMPLATE_NAME_MAX, type DayTemplate } from '@app/shared';
import { useId, useState, type FormEvent } from 'react';
import { Button, FormField, Input, Modal } from '@/components/ui';
import { useConfirm } from '@/context/ConfirmContext';
import { useI18n } from '@/context/I18nContext';
import { useStock } from '@/context/StockContext';
import { useToast } from '@/context/ToastContext';
import { ApiError, apiErrorMessage } from '@/lib/api';

/**
 * Name a Day template: save `date` as a new one (`template` missing) or edit one (rename, and
 * "Update from this day" overwrites its tasks with `date`'s). A taken name shows under the field.
 */
export function DayTemplateDialog({
  date,
  template,
  differsFrom,
  onClose,
}: {
  date: string;
  template?: DayTemplate;
  /** #079: save mode on a day that differs from its chosen template: offer to update it. */
  differsFrom?: DayTemplate;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const tx = t.team.plan.dayTemplates;
  const confirm = useConfirm();
  const toast = useToast();
  const { saveDayTemplate, editDayTemplate } = useStock();
  const formId = useId();
  // #199: the template as the dialog opened it (the prop follows the refreshed data)
  const [opened] = useState(template);
  const [name, setName] = useState(opened?.name ?? '');
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  /** Runs a save; a taken name (400 `details.nameTaken`) is shown under the field. */
  const run = async (action: () => Promise<unknown>, done?: () => void) => {
    setBusy(true);
    try {
      await action();
      done?.();
      onClose();
    } catch (err) {
      const taken = err instanceof ApiError && (err.details as { nameTaken?: boolean })?.nameTaken;
      setError(taken ? tx.nameTaken : apiErrorMessage(err, t));
      setBusy(false);
    }
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return setError(tx.nameNeeded);
    if (!opened) return void run(() => saveDayTemplate(trimmed, date));
    if (trimmed === opened.name) return onClose();
    void run(() => editDayTemplate(opened.id, { name: trimmed }));
  };

  const overwrite = (target: DayTemplate) =>
    void run(
      () => editDayTemplate(target.id, { fromDate: date }),
      () => toast.success(tx.updated),
    );

  const update = async () => {
    if (!template) return;
    const ok = await confirm({
      title: tx.updateTitle(template.name),
      confirmLabel: tx.updateConfirm,
    });
    if (ok) overwrite(template);
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={template ? tx.editTitle : tx.saveTitle}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {t.common.cancel}
          </Button>
          {differsFrom && (
            <Button variant="outline" disabled={busy} onClick={() => overwrite(differsFrom)}>
              {tx.updateNamed(differsFrom.name)}
            </Button>
          )}
          <Button type="submit" form={formId} loading={busy}>
            {differsFrom ? tx.saveAsNew : t.common.save}
          </Button>
        </>
      }
    >
      <form id={formId} onSubmit={submit} noValidate className="flex flex-col gap-4">
        {differsFrom && <p className="text-sm text-fg-muted">{tx.differs(differsFrom.name)}</p>}
        <FormField label={tx.name} error={error}>
          <Input
            value={name}
            maxLength={DAY_TEMPLATE_NAME_MAX}
            autoFocus
            onChange={(e) => setName(e.target.value)}
          />
        </FormField>
        {template && (
          <Button type="button" variant="secondary" onClick={() => void update()}>
            {tx.update}
          </Button>
        )}
      </form>
    </Modal>
  );
}
