import {
  suggestPoints,
  type RoomColor,
  type TaskTemplate,
  type TemplatePatchInput,
} from '@app/shared';
import { Trash2 } from 'lucide-react';
import { useId, useState, type FormEvent } from 'react';
import {
  Alert,
  Button,
  ColorSwatches,
  FormField,
  Input,
  Modal,
  Switch,
  Textarea,
} from '@/components/ui';
import { useConfirm } from '@/context/ConfirmContext';
import { useI18n } from '@/context/I18nContext';
import { useStock } from '@/context/StockContext';
import { apiErrorMessage } from '@/lib/api';

const whole = (v: string, min: number, max: number) => {
  const n = Number(v);
  return v.trim() !== '' && Number.isInteger(n) && n >= min && n <= max ? n : undefined;
};

/**
 * Create (`template` missing) or edit one library task. Points follow `suggestPoints(minutes,
 * special)` until the admin types their own; then a "Suggested: N" line offers to go back. When
 * editing, ↑/↓ move the task in the library at once. "One per card" (`single`, off by default)
 * keeps every copy its own card, without a stepper (on and locked for the built-in General cleaning).
 * Edit mode has a trash (left of the footer, confirmed; not for General cleaning). The colour (optional, #053) tints every board card of the task.
 */
export function TemplateDialog({
  template: current,
  onClose,
}: {
  template?: TaskTemplate;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const tx = t.team.library;
  const { addTemplate, editTemplate, removeTemplate } = useStock();
  const confirm = useConfirm();
  const formId = useId();
  // #199: the task as the dialog opened it
  const [template] = useState(current);
  const [title, setTitle] = useState(template?.title ?? '');
  const [description, setDescription] = useState(template?.description ?? '');
  const [minutes, setMinutes] = useState(template ? String(template.minutes) : '');
  const [special, setSpecial] = useState(!!template?.special);
  const [single, setSingle] = useState(!!template?.single);
  const [every, setEvery] = useState<string | undefined>(
    template?.everyDays ? String(template.everyDays) : undefined,
  );
  const [color, setColor] = useState<RoomColor | undefined>(template?.color);
  /** The built-in General cleaning task: always one per card. */
  const builtIn = template?.kind === 'cleaning';
  const [ownPoints, setOwnPoints] = useState<string | undefined>(() =>
    template && template.points !== suggestPoints(template.minutes, !!template.special)
      ? String(template.points)
      : undefined,
  );
  const [errors, setErrors] = useState<{
    title?: string;
    minutes?: string;
    points?: string;
    every?: string;
    server?: string;
  }>({});
  const [busy, setBusy] = useState(false);

  const suggested = suggestPoints(whole(minutes, 0, 600) ?? 0, special);
  const points = ownPoints ?? (minutes.trim() ? String(suggested) : '');

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const m = whole(minutes, 1, 600);
    const p = whole(points, 0, 10000);
    const ev = every === undefined ? undefined : whole(every, 1, 365);
    const next = {
      every: every !== undefined && ev === undefined ? tx.everyNeeded : undefined,
      title: title.trim() ? undefined : tx.titleNeeded,
      minutes: m === undefined ? tx.minutesNeeded : undefined,
      points: p === undefined ? tx.pointsNeeded : undefined,
    };
    setErrors(next);
    if (next.title || next.minutes || next.points || next.every) return;
    const input = {
      title: title.trim(),
      description: description.trim(),
      minutes: m!,
      points: p!,
      special,
      single,
    };
    if (template) {
      // #199: only what differs from the task as the dialog opened it. That also keeps #055: the
      // built-in task's app-translated title isn't stored unless the admin changed it.
      const patch: TemplatePatchInput = {
        ...(input.title !== template.title && { title: input.title }),
        ...(description !== template.description && { description: input.description }),
        ...(input.minutes !== template.minutes && { minutes: input.minutes }),
        ...(input.points !== template.points && { points: input.points }),
        ...(special !== !!template.special && { special }),
        ...(single !== !!template.single && { single }),
        ...((color ?? null) !== (template.color ?? null) && { color: color ?? null }),
        ...((ev ?? null) !== (template.everyDays ?? null) && { everyDays: ev ?? null }),
      };
      if (Object.keys(patch).length) editTemplate(template.id, patch);
      return onClose();
    }
    setBusy(true);
    try {
      await addTemplate({ ...input, ...(color && { color }), ...(ev && { everyDays: ev }) });
      onClose();
    } catch (err) {
      setErrors({ server: apiErrorMessage(err, t) });
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!template) return;
    const ok = await confirm({
      title: tx.removeTitle(template.title),
      description: tx.removeText,
      confirmLabel: tx.removeConfirm,
    });
    if (!ok) return;
    removeTemplate(template.id);
    onClose();
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={template ? tx.editTitle : tx.newTitle}
      footer={
        <>
          {template && !builtIn && (
            <Button
              variant="ghost"
              size="icon-sm"
              className="mr-auto text-fg-muted hover:text-danger"
              onClick={() => void remove()}
              aria-label={tx.remove(template.title)}
              title={tx.remove(template.title)}
            >
              <Trash2 className="h-4 w-4" />
            </Button>
          )}
          <Button variant="ghost" onClick={onClose}>
            {t.common.cancel}
          </Button>
          <Button type="submit" form={formId} loading={busy}>
            {t.common.save}
          </Button>
        </>
      }
    >
      <form id={formId} onSubmit={submit} noValidate className="flex flex-col gap-4">
        <FormField label={tx.title} error={errors.title}>
          <Input value={title} maxLength={80} onChange={(e) => setTitle(e.target.value)} />
        </FormField>
        <FormField label={tx.description}>
          <Textarea
            value={description}
            maxLength={300}
            className="min-h-16"
            onChange={(e) => setDescription(e.target.value)}
          />
        </FormField>
        <div className="flex flex-wrap items-start gap-4">
          <FormField label={tx.minutes} error={errors.minutes}>
            <Input
              type="number"
              inputMode="numeric"
              min={1}
              max={600}
              className="w-28"
              value={minutes}
              onChange={(e) => setMinutes(e.target.value)}
            />
          </FormField>
          <FormField label={tx.points} error={errors.points}>
            <Input
              type="number"
              inputMode="numeric"
              min={0}
              max={10000}
              className="w-28"
              value={points}
              onChange={(e) => setOwnPoints(e.target.value)}
            />
          </FormField>
        </div>
        {ownPoints !== undefined && ownPoints !== String(suggested) && (
          <p className="flex flex-wrap items-center gap-2 text-sm text-fg-muted">
            {tx.suggested(suggested)}
            <Button variant="link" size="sm" onClick={() => setOwnPoints(undefined)}>
              {tx.useSuggested}
            </Button>
          </p>
        )}
        <div className="flex flex-col gap-1">
          <Switch checked={special} onCheckedChange={setSpecial} label={tx.special} />
          <p className="text-sm text-fg-muted">{tx.specialHint}</p>
        </div>
        <div className="flex flex-col gap-1">
          <Switch
            checked={single || builtIn}
            onCheckedChange={setSingle}
            label={tx.single}
            disabled={builtIn}
          />
          <p className="text-sm text-fg-muted">{tx.singleHint}</p>
        </div>
        <div className="flex flex-col gap-2">
          <Switch
            checked={every !== undefined}
            onCheckedChange={(on) => setEvery(on ? '7' : undefined)}
            label={tx.lastDone}
          />
          {every !== undefined && (
            <FormField label={tx.everyDays} error={errors.every}>
              <Input
                type="number"
                inputMode="numeric"
                min={1}
                max={365}
                className="w-28"
                value={every}
                onChange={(ev) => setEvery(ev.target.value)}
              />
            </FormField>
          )}
        </div>
        <div className="flex flex-col gap-2">
          <span className="text-sm font-medium">{tx.color}</span>
          <ColorSwatches
            value={color}
            onChange={setColor}
            label={tx.color}
            names={t.settings.rooms.colors}
            noneLabel={tx.noColor}
          />
        </div>
        {errors.server && <Alert tone="danger">{errors.server}</Alert>}
      </form>
    </Modal>
  );
}
