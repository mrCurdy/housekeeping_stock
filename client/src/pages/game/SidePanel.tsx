import { Pause, Volume2 } from 'lucide-react';
import type { ComponentType } from 'react';
import { useI18n } from '@/context/I18nContext';
import { createMatrix, stamp, type Sprite } from '@/game/matrix';
import { cn } from '@/lib/cn';
import { Lcd } from './Lcd';

export interface PanelValues {
  score: number;
  record: number;
  speed: number;
  level: number;
  /** The next piece. */
  next?: Sprite;
  /** In the menu: the game's name, over that box. */
  name?: string;
  /** In the menu, for a game with variants: its number, shown in that box instead. */
  variant?: number;
  /** The chosen variant's name, under its number. */
  variantName?: string;
  /** Lives left; shown in the same box when there is no next piece. */
  lives?: number;
  /** The device is off: the figures fade like unlit segments. */
  off?: boolean;
  sound: boolean;
  paused: boolean;
}

/** The side box's 4 × 4: the next piece, or one segment per life. */
function preview({ next, lives = 0 }: PanelValues): boolean[][] {
  const box = Array.from({ length: 4 }, () => Array<boolean>(4).fill(false));
  if (!next) return box.map((row, y) => row.map((_, x) => y === 3 && x < lives));
  const stamped = stamp(createMatrix(), next, 0, 0);
  return box.map((row, y) => row.map((_, x) => stamped[y]![x]!));
}

function Figure({ term, value }: { term: string; value: number }) {
  return (
    <div>
      <dt className="text-device leading-tight">{term}</dt>
      <dd className="font-mono text-device-lg leading-tight font-bold tabular-nums">{value}</dd>
    </div>
  );
}

/** An LCD sign: faint like an unlit segment until it is on. */
function Sign({
  icon: Icon,
  on,
  label,
}: {
  icon: ComponentType<{ className?: string }>;
  on: boolean;
  label: string;
}) {
  return (
    <span
      className={cn('flex', on ? 'text-lcd-on' : 'text-lcd-off')}
      {...(on ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })}
    >
      <Icon className="h-[5cqmin] w-[5cqmin]" />
    </span>
  );
}

export function SidePanel(values: PanelValues) {
  const { t } = useI18n();
  const tx = t.game;
  return (
    <div
      className={cn(
        'flex w-[24cqmin] flex-col justify-between',
        values.off ? 'text-lcd-off' : 'text-lcd-on',
      )}
    >
      <dl className="flex flex-col gap-[2cqmin] landscape-phone:gap-[1cqmin]">
        <Figure term={tx.score} value={values.score} />
        <Figure term={tx.record} value={values.record} />
        {values.variant !== undefined ? (
          <div>
            <dt className="text-device leading-tight">
              {(values.variantName && values.name) || tx.variant}
            </dt>
            <dd className="font-mono text-device-lg leading-tight font-bold tabular-nums">
              {values.variant}
            </dd>
            {values.variantName && (
              <dd className="text-device leading-tight">{values.variantName}</dd>
            )}
          </div>
        ) : (
          <div>
            <dt className="text-device leading-tight">
              {values.name ?? (!values.next && values.lives !== undefined ? tx.lives : tx.next)}
            </dt>
            <dd>
              <Lcd matrix={preview(values)} className="h-[14cqmin] w-[14cqmin]" />
            </dd>
          </div>
        )}
        <Figure term={tx.speed} value={values.speed} />
        <Figure term={tx.level} value={values.level} />
      </dl>
      <div className="flex gap-[3cqmin]">
        <Sign icon={Volume2} on={values.sound} label={tx.soundOn} />
        <Sign icon={Pause} on={values.paused} label={tx.paused} />
      </div>
    </div>
  );
}
