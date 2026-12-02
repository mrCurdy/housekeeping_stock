import {
  DEFAULT_SALUTE_TEXT,
  normalizeSalute,
  SALUTE_COLOR_SETS,
  salutePalette,
  SALUTE_TEXT_MAX,
  type SaluteColors,
  type TeamMember,
} from '@app/shared';
import { useCallback, useId, useState, type FormEvent } from 'react';
import { Salute } from '@/components/Salute';
import { Button, Checkbox, FormField, Input, Modal } from '@/components/ui';
import { useI18n } from '@/context/I18nContext';
import { useStock } from '@/context/StockContext';
import { cn } from '@/lib/cn';

/** A small row of dots showing a colour set (`theme` uses the semantic tokens). */
function Swatch({ set }: { set: SaluteColors }) {
  const colors = salutePalette(set);
  return (
    <span aria-hidden className="flex gap-0.5">
      {colors
        ? colors.map((c) => (
            <span key={c} className="h-3 w-3 rounded-full" style={{ backgroundColor: c }} />
          ))
        : ['bg-primary', 'bg-success', 'bg-warning', 'bg-info', 'bg-danger'].map((c) => (
            <span key={c} className={cn('h-3 w-3 rounded-full', c)} />
          ))}
    </span>
  );
}

/**
 * The admin's editor for one member's 100 % fireworks: text (placeholder = the app's salute
 * text), colour set, on/off, and Preview that plays them right here. Save sends the normalized
 * salute (all defaults = cleared).
 */
export function FireworksDialog({ member, onClose }: { member: TeamMember; onClose: () => void }) {
  const { t } = useI18n();
  const tx = t.team.profiles;
  const { data, setMemberSalute } = useStock();
  const formId = useId();
  const appText = data.settings.saluteText || DEFAULT_SALUTE_TEXT;
  const [text, setText] = useState(member.salute?.text ?? '');
  const [colors, setColors] = useState<SaluteColors>(member.salute?.colors ?? 'theme');
  const [on, setOn] = useState(!member.salute?.off);
  const [preview, setPreview] = useState(false);
  const endPreview = useCallback(() => setPreview(false), []);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setMemberSalute(member.id, normalizeSalute({ text, colors, off: !on }) ?? {});
    onClose();
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={tx.fireworksTitle(member.name)}
      description={tx.fireworksHint}
      size="sm"
      footer={
        <>
          <Button variant="ghost" onClick={() => setPreview(true)} disabled={preview}>
            {tx.preview}
          </Button>
          <Button variant="ghost" onClick={onClose}>
            {t.common.cancel}
          </Button>
          <Button type="submit" form={formId}>
            {t.common.save}
          </Button>
        </>
      }
    >
      <form id={formId} onSubmit={submit} noValidate className="flex flex-col gap-4">
        <Checkbox label={tx.fireworksOn} checked={on} onChange={(e) => setOn(e.target.checked)} />
        <FormField label={tx.fireworksTextLabel}>
          <Input
            value={text}
            maxLength={SALUTE_TEXT_MAX}
            placeholder={appText}
            disabled={!on}
            onChange={(e) => setText(e.target.value)}
          />
        </FormField>
        <fieldset className="flex flex-col gap-2" disabled={!on}>
          <legend className="mb-2 text-sm font-medium">{tx.fireworksColors}</legend>
          <div className="flex flex-wrap gap-2">
            {SALUTE_COLOR_SETS.map((set) => (
              <button
                key={set}
                type="button"
                aria-pressed={colors === set}
                onClick={() => setColors(set)}
                className={cn(
                  'focus-ring inline-flex items-center gap-2 rounded-full border px-3 py-1 text-sm disabled:opacity-60',
                  colors === set
                    ? 'border-primary bg-primary-soft text-fg'
                    : 'border-border bg-surface text-fg-muted hover:text-fg',
                )}
              >
                <Swatch set={set} />
                {tx.colorSets[set]}
              </button>
            ))}
          </div>
        </fieldset>
      </form>
      {preview && (
        <Salute text={text.trim() || appText} colors={salutePalette(colors)} onDone={endPreview} />
      )}
    </Modal>
  );
}
