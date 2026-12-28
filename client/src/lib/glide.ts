/**
 * Sideways scrolling with inertia (#158): the strip sets off softly, slows down and keeps its speed when
 * the goal moves on the way (another wheel notch). A hand on it or any other scroll wins. Reduced
 * motion: at once.
 */
import { canMorph } from './morphDom';

/** How hard it is pulled to its goal (1/s): higher = quicker. */
const PULL = 13;

const running = new WeakMap<HTMLElement, { to: number; stop: () => void }>();

export function glideTo(el: HTMLElement, left: number) {
  const now = running.get(el);
  if (!canMorph()) {
    now?.stop();
    el.scrollLeft = left;
    return;
  }
  const to = Math.min(el.scrollWidth - el.clientWidth, Math.max(0, left));
  if (now) {
    now.to = to;
    return;
  }
  let at = el.scrollLeft;
  if (Math.abs(to - at) < 1) return;
  let shown = at;
  let speed = 0;
  let last: number | undefined;
  let frame = 0;
  const stop = () => {
    cancelAnimationFrame(frame);
    running.delete(el);
    el.removeEventListener('pointerdown', stop);
    el.removeEventListener('touchstart', stop);
  };
  const run = { to, stop };
  const tick = (time: number) => {
    // Somebody else scrolled it: the scrollbar, Shift+wheel, a swipe
    if (Math.abs(el.scrollLeft - shown) > 2) return stop();
    let rest = Math.min(48, time - (last ?? time - 16)) / 1000;
    last = time;
    for (; rest > 0; rest -= 0.004) {
      const dt = Math.min(0.004, rest);
      speed += (PULL * PULL * (run.to - at) - 2 * PULL * speed) * dt;
      at += speed * dt;
    }
    const there = Math.abs(run.to - at) < 0.5 && Math.abs(speed) < 20;
    if (there) at = run.to;
    el.scrollLeft = at;
    shown = el.scrollLeft; // browsers round it
    if (there) stop();
    else frame = requestAnimationFrame(tick);
  };
  running.set(el, run);
  el.addEventListener('pointerdown', stop);
  el.addEventListener('touchstart', stop, { passive: true });
  frame = requestAnimationFrame(tick);
}

/** From where it is going, so that quick wheel notches add up. */
export const glideBy = (el: HTMLElement, by: number) =>
  glideTo(el, (running.get(el)?.to ?? el.scrollLeft) + by);
