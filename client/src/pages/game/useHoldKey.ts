import { useEffect, useRef, useState, type MouseEvent, type PointerEvent } from 'react';

/** A held arrow acts again after this long, then this often (ms). */
export const REPEAT_DELAY_MS = 200;
export const REPEAT_MS = 80;

/**
 * One key of the device: acts when it goes down, not when it comes up, and with `repeat` goes on
 * while held. Each key keeps its own pointer, so several fingers work at once. A lifted, cancelled
 * or slid-off pointer releases it. A keyboard click (`detail` 0) acts once.
 */
export function useHoldKey(onPress: () => void, repeat = false) {
  const [pressed, setPressed] = useState(false);
  const pointer = useRef<number | null>(null);
  const timer = useRef<number | undefined>(undefined);
  // The repeat must call the latest handler, not the one of the render it started in
  const press = useRef(onPress);
  useEffect(() => {
    press.current = onPress;
  });
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const release = (e: PointerEvent) => {
    if (pointer.current !== e.pointerId) return;
    pointer.current = null;
    window.clearTimeout(timer.current);
    setPressed(false);
  };
  const again = (ms: number) => {
    timer.current = window.setTimeout(() => {
      press.current();
      again(REPEAT_MS);
    }, ms);
  };

  return {
    'data-pressed': pressed || undefined,
    onPointerDown: (e: PointerEvent) => {
      // the main button only; a second finger on a held key changes nothing
      if (e.button > 0 || pointer.current !== null) return;
      pointer.current = e.pointerId;
      setPressed(true);
      press.current();
      if (repeat) again(REPEAT_DELAY_MS);
    },
    // A tap or click leaves the focus where it was: the keyboard goes on playing, not the key
    onMouseDown: (e: MouseEvent) => e.preventDefault(),
    onPointerUp: release,
    onPointerCancel: release,
    onPointerLeave: release,
    onLostPointerCapture: release,
    onClick: (e: MouseEvent) => {
      if (e.detail === 0) press.current();
    },
  };
}
