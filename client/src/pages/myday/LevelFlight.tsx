import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { LevelBadge } from '@/components/ui';
import type { TeamLevel } from '@app/shared';
import {
  LEVEL_FLY_MS,
  LEVEL_GROW_MS,
  LEVEL_HIGHLIGHT_MS,
  LEVEL_HOLD_MS,
  LEVEL_PEAK_SCALE,
  LEVEL_RISE_PX,
  LEVEL_START_SCALE,
} from './motionTiming';
import type { Point } from './StarFlight';

/**
 * The level-up moment of My day: the new level's brush badge pops up at the tapped Done (`from`),
 * grows while rising, holds, then shrinks and flies in an arc to the score strip's badge (`to`);
 * `onLand` when it arrives (pass a stable `onLand`). Fixed-position in a portal on `body`, like
 * `StarFlight`, and `pointer-events: none`: nothing is covered or blocked. Web Animations API;
 * without it, or with `reduced` motion, nothing flies and `onLand` comes after the same time
 * (`LEVEL_HIGHLIGHT_MS` with reduced motion, while the strip shows its static highlight).
 */
export function LevelFlight({
  level,
  from,
  to,
  reduced,
  onLand,
}: {
  level: TeamLevel;
  from: Point;
  to: Point;
  reduced: boolean;
  onLand: () => void;
}) {
  const ref = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (reduced || !el || typeof el.animate !== 'function') {
      const ms = reduced ? LEVEL_HIGHLIGHT_MS : LEVEL_GROW_MS + LEVEL_HOLD_MS + LEVEL_FLY_MS;
      const timer = setTimeout(onLand, ms);
      return () => clearTimeout(timer);
    }
    const total = LEVEL_GROW_MS + LEVEL_HOLD_MS + LEVEL_FLY_MS;
    const grown = LEVEL_GROW_MS / total;
    const held = (LEVEL_GROW_MS + LEVEL_HOLD_MS) / total;
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const up = -LEVEL_RISE_PX;
    const anim = el.animate(
      [
        {
          transform: `translate(0, 0) scale(${LEVEL_START_SCALE})`,
          opacity: 0,
          easing: 'ease-out',
        },
        {
          transform: `translate(0, ${up}px) scale(${LEVEL_PEAK_SCALE})`,
          opacity: 1,
          offset: grown,
        },
        {
          transform: `translate(0, ${up}px) scale(${LEVEL_PEAK_SCALE})`,
          opacity: 1,
          offset: held,
          easing: 'ease-in',
        },
        {
          // the arc: sideways late, upwards early
          transform: `translate(${dx * 0.25}px, ${up + (dy - up) * 0.7}px) scale(1.2)`,
          opacity: 1,
          offset: held + (1 - held) / 2,
          easing: 'ease-out',
        },
        { transform: `translate(${dx}px, ${dy}px) scale(1)`, opacity: 1 },
      ],
      { duration: total, fill: 'forwards' },
    );
    anim.onfinish = onLand;
    return () => {
      anim.onfinish = null;
      anim.cancel();
    };
  }, [from, to, reduced, onLand]);

  if (reduced) return null;
  return createPortal(
    <span
      ref={ref}
      data-level-flight
      aria-hidden
      className="pointer-events-none fixed z-50 h-0 w-0"
      style={{ left: from.x, top: from.y }}
    >
      <span className="absolute left-0 top-0 -translate-x-1/2 -translate-y-1/2 whitespace-nowrap rounded-full shadow-pop">
        <LevelBadge level={level} />
      </span>
    </span>,
    document.body,
  );
}
