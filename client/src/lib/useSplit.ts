import { useLayoutEffect, useState } from 'react';
import { useIsDesktop } from './useIsDesktop';

/**
 * From this content width a list and an open card fit side by side (px): the card's 28rem, the gap
 * and three room tiles.
 */
export const SPLIT_MIN = 696;

/** The columns of that split: the card never under 28rem, so unit names don't break mid-word. */
export const SPLIT_COLS = 'grid-cols-[minmax(0,1fr)_minmax(28rem,1.2fr)]';

/**
 * Is the element wide enough for a list with the open card on its right? Measured, not a media query,
 * because the open menu takes its share of the window. Give the returned ref to an element that is
 * always there and as wide as the page's content. Without ResizeObserver (jsdom): the window's width.
 */
export function useSplit(): [(el: HTMLElement | null) => void, boolean] {
  const desktop = useIsDesktop();
  const [el, setEl] = useState<HTMLElement | null>(null);
  const [wide, setWide] = useState<boolean>();
  useLayoutEffect(() => {
    if (!el || typeof ResizeObserver !== 'function') return;
    const measure = () => setWide(el.clientWidth >= SPLIT_MIN);
    measure();
    const sizes = new ResizeObserver(measure);
    sizes.observe(el);
    return () => sizes.disconnect();
  }, [el]);
  return [setEl, wide ?? desktop];
}
