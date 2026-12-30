import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp } from 'lucide-react';
import type { ReactNode } from 'react';
import { useI18n } from '@/context/I18nContext';
import type { Button } from '@/game/engine';
import { cn } from '@/lib/cn';
import { useHoldKey } from './useHoldKey';

// Sizes are in cqmin of the device (1% of its short side), so the keys scale with it and stay
// round. 15 in portrait and 17 in landscape keep a 40 px touch target at 320 × 568 and 568 × 320.
const CAP =
  'rounded-full bg-primary text-primary-fg shadow-key group-active:bg-primary-hover group-active:scale-95 group-active:shadow-key-pressed group-data-pressed:bg-primary-hover group-data-pressed:scale-95 group-data-pressed:shadow-key-pressed';
const KEY = 'focus-ring group flex flex-col items-center justify-center rounded-full';
const LABEL = 'text-device leading-tight font-medium whitespace-nowrap text-fg-muted';

const HINT = 'text-device leading-none whitespace-nowrap text-fg-muted';

type OnKey = (key: Button) => void;

/** The keyboard key of a device key: only with a mouse, and not part of the button's name. */
function KeyHint({ children }: { children: ReactNode }) {
  return (
    <span aria-hidden className={cn(HINT, 'hidden pointer-fine:block')}>
      {children}
    </span>
  );
}

/** A small round service key with its printed name; the touch target is bigger than the cap. */
function SmallKey({ label, hint, onPress }: { label: string; hint: string; onPress: () => void }) {
  const hold = useHoldKey(onPress);
  return (
    <button
      type="button"
      className={cn(KEY, 'h-[15cqmin] w-full gap-[1cqmin] landscape-phone:h-[17cqmin]')}
      {...hold}
    >
      <span aria-hidden className={cn(CAP, 'h-[7cqmin] w-[7cqmin]')} />
      <span className={LABEL}>{label}</span>
      <KeyHint>{hint}</KeyHint>
    </button>
  );
}

export function ServiceKeys({ onKey }: { onKey: OnKey }) {
  const { t } = useI18n();
  const tx = t.game;
  const keys = [
    ['start', tx.start, `${tx.keys.enter} · P`],
    ['sound', tx.sound, 'M'],
    ['power', tx.power, 'O'],
    ['reset', tx.reset, 'R'],
  ] as const;
  return (
    <div className="grid grid-cols-4">
      {keys.map(([key, label, hint]) => (
        <SmallKey key={key} label={label} hint={hint} onPress={() => onKey(key)} />
      ))}
    </div>
  );
}

const ARROWS = [
  ['up', ChevronUp, 'col-start-2 row-start-1'],
  ['left', ChevronLeft, 'col-start-1 row-start-2'],
  ['right', ChevronRight, 'col-start-3 row-start-2'],
  ['down', ChevronDown, 'col-start-2 row-start-3'],
] as const;

function Arrow({
  label,
  className,
  repeat,
  onPress,
  children,
}: {
  label: string;
  className: string;
  repeat: boolean;
  onPress: () => void;
  children: ReactNode;
}) {
  const hold = useHoldKey(onPress, repeat);
  return (
    <button type="button" aria-label={label} className={cn(KEY, className)} {...hold}>
      <span className={cn(CAP, 'flex h-full w-full items-center justify-center')}>{children}</span>
    </button>
  );
}

/** The cross of four round keys; a held one repeats unless it is in `once`. */
export function DPad({ onKey, once = [] }: { onKey: OnKey; once?: readonly Button[] }) {
  const { t } = useI18n();
  return (
    <div className="grid grid-cols-[repeat(3,15cqmin)] grid-rows-[repeat(3,15cqmin)] landscape-phone:grid-cols-[repeat(3,17cqmin)] landscape-phone:grid-rows-[repeat(3,17cqmin)]">
      {ARROWS.map(([key, Icon, place]) => (
        <Arrow
          key={key}
          label={t.game[key]}
          className={place}
          repeat={!once.includes(key)}
          onPress={() => onKey(key)}
        >
          <Icon className="h-[8cqmin] w-[8cqmin]" />
        </Arrow>
      ))}
      <div
        aria-hidden
        className="col-start-2 row-start-2 hidden flex-col items-center justify-center gap-[1cqmin] pointer-fine:flex"
      >
        <span className={HINT}>{t.game.keys.arrows}</span>
        <span className={HINT}>WASD</span>
      </div>
    </div>
  );
}

export function RotateKey({ onKey }: { onKey: OnKey }) {
  const { t } = useI18n();
  const hold = useHoldKey(() => onKey('rotate'));
  return (
    <button type="button" className={cn(KEY, 'gap-[2cqmin]')} {...hold}>
      <span aria-hidden className={cn(CAP, 'h-[28cqmin] w-[28cqmin]')} />
      <span className={LABEL}>{t.game.rotate}</span>
      <KeyHint>{t.game.keys.space}</KeyHint>
    </button>
  );
}
