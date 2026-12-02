import { Star } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';

/** The flight itself and its wait for the card's star burst (011) to play first. */
export const FLIGHT_MS = 700;
export const FLIGHT_DELAY_MS = 600;
/** The flying star's size: the card's star (h-7 w-7). */
const SIZE = 28;

export interface Point {
  x: number;
  y: number;
}

/**
 * One ⭐ flying in an arc from a special task's card (`from`, the centre of its star) to the month
 * total (`to`), slightly shrinking and spinning; `onLand(id)` when it arrives (pass a stable
 * `onLand`: the flight restarts when a prop changes). Fixed-position, in a
 * portal on `body`. Web Animations API; without it the star just waits the same time.
 */
export function StarFlight({
  id,
  from,
  to,
  onLand,
}: {
  id: number;
  from: Point;
  to: Point;
  onLand: (id: number) => void;
}) {
  const ref = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const el = ref.current;
    const done = () => onLand(id);
    if (!el || typeof el.animate !== 'function') {
      const timer = setTimeout(done, FLIGHT_DELAY_MS + FLIGHT_MS);
      return () => clearTimeout(timer);
    }
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const anim = el.animate(
      [
        { transform: 'translate(0, 0) scale(1) rotate(0deg)' },
        {
          transform: `translate(${dx * 0.25}px, ${dy * 0.7}px) scale(0.9) rotate(200deg)`,
          offset: 0.5,
        },
        { transform: `translate(${dx}px, ${dy}px) scale(0.75) rotate(360deg)` },
      ],
      { duration: FLIGHT_MS, delay: FLIGHT_DELAY_MS, easing: 'ease-out', fill: 'forwards' },
    );
    anim.onfinish = done;
    return () => {
      anim.onfinish = null;
      anim.cancel();
    };
  }, [id, from, to, onLand]);

  return createPortal(
    <span
      ref={ref}
      data-star-flight
      aria-hidden
      className="pointer-events-none fixed z-50"
      style={{ left: from.x - SIZE / 2, top: from.y - SIZE / 2, width: SIZE, height: SIZE }}
    >
      <Star className="h-7 w-7 fill-warning text-warning" />
    </span>,
    document.body,
  );
}
