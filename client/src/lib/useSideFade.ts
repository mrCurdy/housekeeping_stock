import { useEffect, useLayoutEffect, type RefObject } from 'react';

/** What a sideways strip has beyond its edges; `fade-sides` (`styles/index.css`) draws it. */
function mark(el: HTMLElement) {
  const more = el.scrollWidth - el.clientWidth;
  el.toggleAttribute('data-more-left', more > 1 && el.scrollLeft > 1);
  el.toggleAttribute('data-more-right', more - el.scrollLeft > 1);
  if (more <= 1) return;
  // The pinned names stay whole (with the line on their right), and so does the scrollbar
  const pinned = el.querySelector<HTMLElement>('th.sticky.left-0')?.offsetWidth;
  el.style.setProperty('--pinned', `${pinned ? pinned + 1 : 0}px`);
  el.style.setProperty('--bar', `${el.offsetHeight - el.clientHeight}px`);
}

/**
 * Soft edges for a strip that scrolls sideways (give it `overflow-x-auto fade-sides`), each only while
 * there is more behind it (#158). Set without a re-render, like the page's `fade-top`.
 */
export function useSideFade(ref: RefObject<HTMLElement | null>) {
  // New columns or tabs
  useLayoutEffect(() => {
    if (ref.current) mark(ref.current);
  });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const onChange = () => mark(el);
    el.addEventListener('scroll', onChange, { passive: true });
    const sizes = typeof ResizeObserver === 'function' ? new ResizeObserver(onChange) : undefined;
    for (const at of [el, el.firstElementChild]) if (at) sizes?.observe(at);
    return () => {
      el.removeEventListener('scroll', onChange);
      sizes?.disconnect();
    };
  }, [ref]);
}
