import { Paintbrush, Star } from 'lucide-react';
import { type RefObject, useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { LEVEL_TONES, LevelBadge } from '@/components/ui';
import { useI18n } from '@/context/I18nContext';
import { cn } from '@/lib/cn';
import { prefersReducedMotion } from '@/lib/motion';
import { BURST_MS, LEVEL_FLY_MS, LEVEL_UP_MS } from './motionTiming';
import type { LevelUp } from './useMyDay';

const SPARKLE_ANGLES = [0, 45, 90, 135, 180, 225, 270, 315];

/**
 * The "Level up!" moment of My day: a card over a dimmed backdrop (portal on `body`) with the old
 * level's brush flipping into the new level's big `LevelBadge`, a glow ring and a sparkle. After
 * `LEVEL_UP_MS`, a tap anywhere or Escape it shrinks and flies to `target` (the score strip's badge),
 * then `onClose`. Reduced motion: a static card (no animation classes), closed by tap, Escape or the
 * same timer, with no flight. The text is a `role="status"` for screen readers; focus goes to
 * "Tap to continue" and nothing else is trapped.
 */
export function LevelUpOverlay({
  levelUp,
  target,
  onClose,
}: {
  levelUp: LevelUp;
  target: RefObject<HTMLElement | null>;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const tx = t.myDay;
  const [reduced] = useState(prefersReducedMotion);
  const card = useRef<HTMLDivElement>(null);
  const backdrop = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  }, [onClose]);
  const finished = useRef(false);
  const anims = useRef<Animation[]>([]);

  const finish = useCallback(() => {
    if (finished.current) return;
    finished.current = true;
    const el = card.current;
    const to = target.current?.getBoundingClientRect();
    if (reduced || !el || !to || to.width === 0 || typeof el.animate !== 'function') {
      close.current();
      return;
    }
    const from = el.getBoundingClientRect();
    const dx = to.left + to.width / 2 - (from.left + from.width / 2);
    const dy = Math.max(0, to.top) + to.height / 2 - (from.top + from.height / 2);
    const k = Math.max(0.05, to.width / Math.max(1, from.width));
    const fly = el.animate(
      [
        { transform: 'translate(0, 0) scale(1)', opacity: 1 },
        { transform: `translate(${dx}px, ${dy}px) scale(${k})`, opacity: 0.4 },
      ],
      { duration: LEVEL_FLY_MS, easing: 'ease-in', fill: 'forwards' },
    );
    fly.onfinish = () => close.current();
    anims.current.push(fly);
    const fade = backdrop.current?.animate([{ opacity: 1 }, { opacity: 0 }], {
      duration: LEVEL_FLY_MS,
      fill: 'forwards',
    });
    if (fade) anims.current.push(fade);
  }, [reduced, target]);

  useEffect(() => {
    button.current?.focus({ preventScroll: true });
    const timer = setTimeout(finish, LEVEL_UP_MS);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') finish();
    };
    document.addEventListener('keydown', onKey);
    const running = anims.current;
    return () => {
      clearTimeout(timer);
      document.removeEventListener('keydown', onKey);
      for (const a of running) {
        a.onfinish = null;
        a.cancel();
      }
    };
  }, [finish]);

  return createPortal(
    <div
      data-level-up
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      onClick={finish}
    >
      <div
        ref={backdrop}
        aria-hidden
        className={cn('absolute inset-0 bg-bg/80 backdrop-blur-sm', !reduced && 'animate-fade-in')}
      />
      <div
        ref={card}
        className={cn(
          'relative flex w-full max-w-sm flex-col items-center gap-5 rounded-2xl border border-border bg-surface p-6 shadow-pop',
          !reduced && 'animate-pop-in',
        )}
      >
        <div role="status" className="flex flex-col items-center gap-5">
          <p className="text-4xl font-extrabold text-primary">{tx.levelUp}</p>{' '}
          {reduced ? (
            <LevelBadge level={levelUp.to} size="lg" />
          ) : (
            <span
              className={cn('relative rounded-2xl animate-level-ring', LEVEL_TONES[levelUp.to])}
              style={{ perspective: '600px' }}
            >
              <LevelBadge level={levelUp.to} size="lg" className="animate-level-in" />
              <span
                aria-hidden
                className={cn(
                  'absolute inset-0 flex items-center justify-center rounded-2xl border-2 animate-level-out',
                  LEVEL_TONES[levelUp.from],
                )}
              >
                <Paintbrush className="h-24 w-24" />
              </span>
              <span aria-hidden className="pointer-events-none absolute left-1/2 top-1/2">
                {SPARKLE_ANGLES.map((angle) => (
                  <Star
                    key={angle}
                    className="absolute h-6 w-6 fill-warning text-warning animate-star-burst"
                    style={{
                      ['--burst-angle' as string]: `${angle}deg`,
                      animationDuration: `${BURST_MS}ms`,
                      animationDelay: '700ms',
                      animationFillMode: 'both',
                    }}
                  />
                ))}
              </span>
            </span>
          )}
        </div>
        <button
          ref={button}
          type="button"
          className="rounded-md px-3 py-1 text-sm text-fg-muted focus-visible:outline-2 focus-visible:outline-primary"
        >
          {tx.tapToContinue}
        </button>
      </div>
    </div>,
    document.body,
  );
}
