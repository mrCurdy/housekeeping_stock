import { suggestPoints, type RoomColor, type TaskTemplate } from '@app/shared';
import { ArrowDown, ArrowUp } from 'lucide-react';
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
 * The colour (optional, #053) tints every board card of the task.
 */
export function TemplateDialog({
  template,
  onClose,
}: {
  template?: TaskTemplate;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const tx = t.team.library;
  const { data, addTemplate, editTemplate, moveTemplate } = useStock();
  const formId = useId();
  const [title, setTitle] = useState(template?.title ?? '');
  const [description, setDescription] = useState(template?.description ?? '');
  const [minutes, setMinutes] = useState(template ? String(template.minutes) : '');
  const [special, setSpecial] = useState(!!template?.special);
  const [single, setSingle] = useState(!!template?.single);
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
    server?: string;
  }>({});
  const [busy, setBusy] = useState(false);

  const suggested = suggestPoints(whole(minutes, 0, 600) ?? 0, special);
  const points = ownPoints ?? (minutes.trim() ? String(suggested) : '');
  const templates = data.team?.templates ?? [];
  const index = template ? templates.findIndex((x) => x.id === template.id) : -1;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const m = whole(minutes, 1, 600);
    const p = whole(points, 0, 10000);
    const next = {
      title: title.trim() ? undefined : tx.titleNeeded,
      minutes: m === undefined ? tx.minutesNeeded : undefined,
      points: p === undefined ? tx.pointsNeeded : undefined,
    };
    setErrors(next);
    if (next.title || next.minutes || next.points) return;
    const input = {
      title: title.trim(),
      description: description.trim(),
      minutes: m!,
      points: p!,
      special,
      single,
    };
    if (template) {
      // #055: the built-in task's app-translated title isn't stored unless the admin changed it
      const { title: typed, ...other } = input;
      const keep = builtIn && typed === template.title;
      editTemplate(template.id, { ...other, ...(!keep && { title: typed }), color: color ?? null });
      return onClose();
    }
    setBusy(true);
    try {
      await addTemplate({ ...input, ...(color && { color }) });
      onClose();
    } catch (err) {
      setErrors({ server: apiErrorMessage(err, t) });
      setBusy(false);
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={template ? tx.editTitle : tx.newTitle}
      footer={
        <>
          {index >= 0 && (
            <div className="mr-auto flex gap-1">
              <Button
                variant="ghost"
                size="icon-sm"
                disabled={index === 0}
                onClick={() => moveTemplate(index, index - 1)}
                aria-label={tx.moveUp}
                title={tx.moveUp}
              >
                <ArrowUp className="h-4 w-4" />
              </Button>
              <Button
                variant="ghost"
                size="icon-sm"
                disabled={index === templates.length - 1}
                onClick={() => moveTemplate(index, index + 1)}
                aria-label={tx.moveDown}
                title={tx.moveDown}
              >
                <ArrowDown className="h-4 w-4" />
              </Button>
            </div>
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
