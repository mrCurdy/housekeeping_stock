import { type RefObject, useLayoutEffect, useRef } from 'react';
import { prefersReducedMotion } from '@/lib/motion';

/** How long a card takes to slide to its new place. */
export const FLIP_MS = 400;
/** The wait before it starts, so the tap is still seen where it happened. */
export const FLIP_DELAY_MS = 300;

/**
 * FLIP for a list: after each render, every child with `data-flip-id` that moved (its `offsetTop`
 * inside the positioned `container` changed) slides from its old place to the new one with the Web
 * Animations API, after `FLIP_DELAY_MS` (holding the old place meanwhile). Nothing with reduced motion or where `animate` is missing.
 */
export function useFlip(container: RefObject<HTMLElement | null>) {
  const tops = useRef(new Map<string, number>());

  useLayoutEffect(() => {
    const root = container.current;
    if (!root) return;
    const next = new Map<string, number>();
    const still = prefersReducedMotion();
    for (const el of root.querySelectorAll<HTMLElement>('[data-flip-id]')) {
      const id = el.dataset.flipId!;
      const top = el.offsetTop;
      next.set(id, top);
      const before = tops.current.get(id);
      const dy = before === undefined ? 0 : before - top;
      if (dy && !still && typeof el.animate === 'function') {
        el.animate([{ transform: `translateY(${dy}px)` }, { transform: 'translateY(0)' }], {
          duration: FLIP_MS,
          delay: FLIP_DELAY_MS,
          fill: 'backwards',
          easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)',
        });
      }
    }
    tops.current = next;
  });
}
