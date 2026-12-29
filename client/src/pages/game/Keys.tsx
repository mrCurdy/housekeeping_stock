import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp } from 'lucide-react';
import type { ReactNode } from 'react';
import { useI18n } from '@/context/I18nContext';
import { cn } from '@/lib/cn';

// Sizes are in cqw of the device, so the keys scale with it and stay round. 15cqw keeps a
// touch target of 40 px on the narrowest phone (320 px).
const CAP =
  'rounded-full bg-primary text-primary-fg shadow-card group-active:bg-primary-hover group-active:scale-95';
const KEY = 'focus-ring group flex flex-col items-center justify-center rounded-full';
const LABEL = 'text-device leading-tight font-medium whitespace-nowrap text-fg-muted';

/** A small round service key with its printed name; the touch target is bigger than the cap. */
function SmallKey({ label }: { label: string }) {
  return (
    <button type="button" className={cn(KEY, 'h-[15cqw] w-full gap-[1cqw]')}>
      <span aria-hidden className={cn(CAP, 'h-[7cqw] w-[7cqw]')} />
      <span className={LABEL}>{label}</span>
    </button>
  );
}

export function ServiceKeys() {
  const { t } = useI18n();
  const tx = t.game;
  return (
    <div className="grid grid-cols-4">
      {[tx.start, tx.sound, tx.power, tx.reset].map((label) => (
        <SmallKey key={label} label={label} />
      ))}
    </div>
  );
}

function Arrow({ label, className, icon }: { label: string; className: string; icon: ReactNode }) {
  return (
    <button type="button" aria-label={label} className={cn(KEY, 'h-[15cqw] w-[15cqw]', className)}>
      <span className={cn(CAP, 'flex h-full w-full items-center justify-center')}>{icon}</span>
    </button>
  );
}

/** The cross of four round keys. */
export function DPad() {
  const { t } = useI18n();
  const tx = t.game;
  const icon = 'h-[8cqw] w-[8cqw]';
  return (
    <div className="grid grid-cols-[repeat(3,15cqw)] grid-rows-[repeat(3,15cqw)]">
      <Arrow
        label={tx.up}
        className="col-start-2 row-start-1"
        icon={<ChevronUp className={icon} />}
      />
      <Arrow
        label={tx.left}
        className="col-start-1 row-start-2"
        icon={<ChevronLeft className={icon} />}
      />
      <Arrow
        label={tx.right}
        className="col-start-3 row-start-2"
        icon={<ChevronRight className={icon} />}
      />
      <Arrow
        label={tx.down}
        className="col-start-2 row-start-3"
        icon={<ChevronDown className={icon} />}
      />
    </div>
  );
}

export function RotateKey() {
  const { t } = useI18n();
  return (
    <button type="button" className={cn(KEY, 'gap-[2cqw]')}>
      <span aria-hidden className={cn(CAP, 'h-[28cqw] w-[28cqw]')} />
      <span className={LABEL}>{t.game.rotate}</span>
    </button>
  );
}
