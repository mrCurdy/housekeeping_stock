import { pinSchema, type TeamMember } from '@app/shared';
import {
  Archive,
  ArchiveRestore,
  GripVertical,
  KeyRound,
  Palette,
  Sparkles,
  Trash2,
  Users,
} from 'lucide-react';
import { useId, useState, type FormEvent } from 'react';
import {
  Alert,
  Badge,
  Button,
  Card,
  CardBody,
  CardDescription,
  CardHeader,
  CardTitle,
  ColorSwatches,
  CommitInput,
  EmptyState,
  FormField,
  Input,
  Modal,
} from '@/components/ui';
import { useConfirm } from '@/context/ConfirmContext';
import { useI18n } from '@/context/I18nContext';
import { useStock } from '@/context/StockContext';
import { useToast } from '@/context/ToastContext';
import type { Messages } from '@/i18n/en';
import { ApiError, apiErrorMessage } from '@/lib/api';
import { cn } from '@/lib/cn';
import { ROOM_COLOR_CLASSES } from '@/lib/roomColors';
import { useDragSort } from '@/lib/useDragSort';
import { GRIP } from '../settings/UnitGroups';
import { FireworksDialog } from './FireworksDialog';

type Taken = keyof Messages['team']['profiles']['takenBy'];

/** A failed PIN request as text: a taken PIN names who has it (`details.pinTakenBy`). */
function pinError(err: unknown, t: Messages): string {
  const by = err instanceof ApiError && (err.details as { pinTakenBy?: Taken })?.pinTakenBy;
  return by
    ? (t.team.profiles.takenBy[by] ?? t.team.profiles.takenBy.member)
    : apiErrorMessage(err, t);
}

const digits = (v: string) => v.replace(/\D/g, '').slice(0, 4);
const PIN_FIELD = {
  type: 'password',
  inputMode: 'numeric',
  autoComplete: 'new-password',
  maxLength: 4,
  className: 'w-32 tracking-[0.3em]',
} as const;

/**
 * #054: the member's board colour (admin only: Plan tab, grey Day cards). A swatch saves at once;
 * the member's own app never shows it.
 */
function BoardColorDialog({ member, onClose }: { member: TeamMember; onClose: () => void }) {
  const { t } = useI18n();
  const tx = t.team.profiles;
  const { data, setMemberColor } = useStock();
  const color = data.team?.members.find((x) => x.id === member.id)?.color;
  return (
    <Modal
      open
      onClose={onClose}
      title={tx.boardColorOf(member.name)}
      description={tx.boardColorText}
      size="sm"
      footer={<Button onClick={onClose}>{t.common.close}</Button>}
    >
      <ColorSwatches
        value={color}
        onChange={(c) => setMemberColor(member.id, c)}
        label={tx.boardColor}
        names={t.settings.rooms.colors}
        noneLabel={t.team.library.noColor}
      />
    </Modal>
  );
}

/** Name + 4-digit PIN → a new profile. Errors (a taken PIN) show under the form. */
function AddMemberForm() {
  const { t } = useI18n();
  const tx = t.team.profiles;
  const { addMember } = useStock();
  const titleId = useId();
  const [name, setName] = useState('');
  const [pin, setPin] = useState('');
  const [errors, setErrors] = useState<{ name?: string; pin?: string; server?: string }>({});
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return setErrors({ name: tx.nameNeeded });
    if (!pinSchema.safeParse(pin).success) return setErrors({ pin: t.settings.pins.useDigits });
    setErrors({});
    setBusy(true);
    try {
      await addMember(trimmed, pin);
      setName('');
      setPin('');
    } catch (err) {
      setErrors({ server: pinError(err, t) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <form aria-labelledby={titleId} onSubmit={submit} noValidate className="flex flex-col gap-3">
      <h4 id={titleId} className="font-semibold">
        {tx.add}
      </h4>
      <div className="flex flex-wrap items-start gap-3">
        <FormField label={tx.name} error={errors.name}>
          <Input value={name} maxLength={40} onChange={(e) => setName(e.target.value)} />
        </FormField>
        <FormField label={tx.pin} error={errors.pin}>
          <Input {...PIN_FIELD} value={pin} onChange={(e) => setPin(digits(e.target.value))} />
        </FormField>
      </div>
      {errors.server && <Alert tone="danger">{errors.server}</Alert>}
      <div>
        <Button type="submit" loading={busy}>
          {tx.add}
        </Button>
      </div>
    </form>
  );
}

/** A new PIN for one member (their devices are logged out). */
function PinDialog({ member, onClose }: { member: TeamMember; onClose: () => void }) {
  const { t } = useI18n();
  const tx = t.team.profiles;
  const { setMemberPin } = useStock();
  const toast = useToast();
  const formId = useId();
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!pinSchema.safeParse(pin).success) return setError(t.settings.pins.useDigits);
    setError(undefined);
    setBusy(true);
    try {
      await setMemberPin(member.id, pin);
      toast.success(tx.pinChanged);
      onClose();
    } catch (err) {
      setError(pinError(err, t));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={tx.pinTitle(member.name)}
      description={tx.pinText}
      size="sm"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {t.common.cancel}
          </Button>
          <Button type="submit" form={formId} loading={busy}>
            {t.common.save}
          </Button>
        </>
      }
    >
      <form id={formId} onSubmit={submit} noValidate>
        <FormField label={t.settings.pins.newPin} error={error}>
          <Input {...PIN_FIELD} value={pin} onChange={(e) => setPin(digits(e.target.value))} />
        </FormField>
      </form>
    </Modal>
  );
}

/**
 * The Profiles tab: every member in display order (drag the grip), rename in place, a new PIN,
 * their 100 % fireworks (text, colours, on/off, preview), the admin's board colour (#054),
 * archive / unarchive and delete (both confirmed; a member with task history can't be deleted),
 * and the add form.
 */
export function Profiles() {
  const { t } = useI18n();
  const tx = t.team.profiles;
  const { data, renameMember, setMemberArchived, removeMember, moveMember } = useStock();
  const confirm = useConfirm();
  const toast = useToast();
  const members = data.team?.members ?? [];
  const sort = useDragSort(members.length, moveMember);
  const [pinFor, setPinFor] = useState<TeamMember>();
  const [fireworksFor, setFireworksFor] = useState<TeamMember>();
  const [colorFor, setColorFor] = useState<TeamMember>();

  const archive = async (m: TeamMember) => {
    const on = !m.archived;
    const ok = await confirm({
      title: on ? tx.archiveTitle(m.name) : tx.unarchiveTitle(m.name),
      description: on ? tx.archiveText : tx.unarchiveText,
      confirmLabel: on ? tx.archiveConfirm : tx.unarchiveConfirm,
      danger: false,
    });
    if (ok) setMemberArchived(m.id, on);
  };

  const remove = async (m: TeamMember) => {
    const ok = await confirm({
      title: tx.removeTitle(m.name),
      description: tx.removeText,
      confirmLabel: tx.removeConfirm,
    });
    if (!ok) return;
    try {
      await removeMember(m.id);
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) toast.error(tx.hasHistory(m.name));
      else toast.error(t.common.notSaved, apiErrorMessage(err, t));
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>{tx.title}</CardTitle>
        <CardDescription>{tx.description}</CardDescription>
      </CardHeader>
      <CardBody className="flex flex-col gap-6">
        {members.length === 0 ? (
          <EmptyState icon={<Users />} title={tx.none} />
        ) : (
          <ul className="flex max-w-xl flex-col gap-2">
            {members.map((m, i) => (
              <li
                key={m.id}
                ref={sort.rowRef(i)}
                style={sort.rowStyle(i)}
                className={cn(
                  'flex items-center gap-1 rounded-md bg-surface',
                  sort.dragging === i && 'shadow-lg ring-1 ring-border',
                )}
              >
                {members.length > 1 && (
                  <button
                    type="button"
                    title={tx.drag}
                    aria-label={tx.dragNamed(m.name)}
                    className={cn(GRIP, sort.dragging === i && 'cursor-grabbing')}
                    {...sort.handleProps(i)}
                  >
                    <GripVertical className="h-4 w-4" />
                  </button>
                )}
                <span
                  data-swatch={m.look?.palette ?? 'violet'}
                  role="img"
                  aria-label={t.palette.current(t.palette.names[m.look?.palette ?? 'violet'])}
                  title={t.palette.current(t.palette.names[m.look?.palette ?? 'violet'])}
                  className="ml-1 h-3 w-3 shrink-0 rounded-full"
                />
                <CommitInput
                  value={m.name}
                  maxLength={40}
                  aria-label={tx.nameOf(m.name)}
                  className={cn('min-w-0 flex-1', m.archived && 'text-fg-muted')}
                  onCommit={(text) => {
                    if (text.trim() && text.trim() !== m.name) renameMember(m.id, text.trim());
                  }}
                />
                {m.archived && <Badge tone="warning">{tx.archived}</Badge>}
                <Button
                  variant="ghost"
                  size="icon-sm"
                  onClick={() => setFireworksFor(m)}
                  aria-label={tx.fireworks(m.name)}
                  title={tx.fireworks(m.name)}
                  className={cn(m.salute?.off && 'text-fg-muted opacity-60')}
                >
                  <Sparkles className="h-4 w-4" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  onClick={() => setColorFor(m)}
                  aria-label={tx.boardColorOf(m.name)}
                  title={tx.boardColorOf(m.name)}
                >
                  {m.color ? (
                    <span
                      aria-hidden
                      className={cn('h-3.5 w-3.5 rounded-full', ROOM_COLOR_CLASSES[m.color].dot)}
                    />
                  ) : (
                    <Palette className="h-4 w-4" />
                  )}
                </Button>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  onClick={() => setPinFor(m)}
                  aria-label={tx.changePin(m.name)}
                  title={tx.changePin(m.name)}
                >
                  <KeyRound className="h-4 w-4" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  onClick={() => void archive(m)}
                  aria-label={m.archived ? tx.unarchive(m.name) : tx.archive(m.name)}
                  title={m.archived ? tx.unarchive(m.name) : tx.archive(m.name)}
                >
                  {m.archived ? (
                    <ArchiveRestore className="h-4 w-4" />
                  ) : (
                    <Archive className="h-4 w-4" />
                  )}
                </Button>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  onClick={() => void remove(m)}
                  aria-label={tx.remove(m.name)}
                  title={tx.remove(m.name)}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </li>
            ))}
          </ul>
        )}
        <AddMemberForm />
      </CardBody>
      {pinFor && <PinDialog member={pinFor} onClose={() => setPinFor(undefined)} />}
      {colorFor && <BoardColorDialog member={colorFor} onClose={() => setColorFor(undefined)} />}
      {fireworksFor && (
        <FireworksDialog member={fireworksFor} onClose={() => setFireworksFor(undefined)} />
      )}
    </Card>
  );
}
