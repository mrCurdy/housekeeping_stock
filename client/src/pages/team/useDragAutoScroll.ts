import { useEffect } from 'react';

/** How close to a column's or the window's top/bottom edge a drag starts scrolling it. */
export const EDGE = 48;
/** Fastest scroll, in px per frame, with the pointer right at the edge. */
const MAX_STEP = 16;
/** No dragover for this long (the pointer left the window): stop scrolling. */
const STALE_MS = 250;

/** Speed for a pointer `dist` px inside an edge: 0 outside it, growing to MAX_STEP at the edge. */
const step = (dist: number) =>
  dist >= EDGE ? 0 : Math.ceil((MAX_STEP * (EDGE - Math.max(0, dist))) / EDGE);

const scrollsY = (el: Element) => {
  const { overflowY } = getComputedStyle(el);
  return (overflowY === 'auto' || overflowY === 'scroll') && el.scrollHeight > el.clientHeight;
};

/** The px to scroll for a pointer at `y` over `target`: a scrolling ancestor near its edge, else the window. */
function scrollFor(target: EventTarget | null, y: number): { el: Element | null; dy: number } {
  for (let el = target instanceof Element ? target : null; el; el = el.parentElement) {
    if (el === document.documentElement || el === document.body || !scrollsY(el)) continue;
    const r = el.getBoundingClientRect();
    const down = step(r.bottom - y);
    if (down && el.scrollTop + el.clientHeight < el.scrollHeight) return { el, dy: down };
    const up = step(y - r.top);
    if (up && el.scrollTop > 0) return { el, dy: -up };
  }
  const down = step(window.innerHeight - y);
  if (down) return { el: null, dy: down };
  return { el: null, dy: -step(y) };
}

/**
 * While a native drag carrying one of `types` is in progress, a pointer near the top/bottom edge of
 * the scrolling column under it scrolls that column, near the window's edge the window (faster
 * closer to the edge). Listens on `document` in the capture phase without cancelling or stopping
 * anything, so the drop targets (which stop propagation) still work. Stops on drop / dragend.
 * Pass a constant `types` list (a new array each render restarts the listeners).
 */
export function useDragAutoScroll(types: readonly string[]) {
  useEffect(() => {
    let frame = 0;
    let last = { target: null as EventTarget | null, y: 0, at: 0 };

    const stop = () => {
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
    };
    const tick = () => {
      frame = 0;
      if (Date.now() - last.at > STALE_MS) return;
      const { el, dy } = scrollFor(last.target, last.y);
      if (!dy) return;
      if (el) el.scrollTop += dy;
      else window.scrollBy(0, dy);
      frame = requestAnimationFrame(tick);
    };
    const onDragOver = (e: Event) => {
      const d = e as DragEvent;
      const carried = d.dataTransfer?.types;
      if (!carried || !types.some((t) => Array.from(carried).includes(t))) return;
      last = { target: e.target, y: d.clientY, at: Date.now() };
      if (!frame) frame = requestAnimationFrame(tick);
    };

    document.addEventListener('dragover', onDragOver, true);
    document.addEventListener('drop', stop, true);
    document.addEventListener('dragend', stop, true);
    return () => {
      stop();
      document.removeEventListener('dragover', onDragOver, true);
      document.removeEventListener('drop', stop, true);
      document.removeEventListener('dragend', stop, true);
    };
  }, [types]);
}
