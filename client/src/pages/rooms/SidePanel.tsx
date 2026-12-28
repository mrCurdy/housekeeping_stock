import { useLayoutEffect, useRef, type ReactNode, type RefObject } from 'react';
import { cn } from '@/lib/cn';

/**
 * The open room card beside a list: `main` scrolls under the header, so the panel stays in view and
 * scrolls on its own. Its content dissolves at an edge that has more behind it (`fade-edges`), set
 * without a re-render like the page's own `fade-top`.
 */
export function SidePanel({
  side = true,
  panelRef,
  children,
}: {
  /** False: no room beside the list, a plain box in the page's flow (the card keeps its state). */
  side?: boolean;
  panelRef?: RefObject<HTMLDivElement | null>;
  children: ReactNode;
}) {
  const own = useRef<HTMLDivElement>(null);
  const ref = panelRef ?? own;
  const mark = () => {
    const el = ref.current;
    if (!el) return;
    el.toggleAttribute('data-more-above', el.scrollTop > 1);
    // The content's own height: a card's shape on its way to a new size (`lib/flow.ts`) doesn't count
    const { offsetHeight } = el.firstElementChild as HTMLElement;
    el.toggleAttribute('data-more-below', offsetHeight - el.clientHeight - el.scrollTop > 1);
  };
  // Another room, a folded group or a longer note; the observer covers what changes inside the card
  useLayoutEffect(mark);
  useLayoutEffect(() => {
    if (typeof ResizeObserver !== 'function') return;
    const sizes = new ResizeObserver(mark);
    sizes.observe(ref.current!);
    sizes.observe(ref.current!.firstElementChild!);
    return () => sizes.disconnect();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div
      ref={ref}
      data-testid="side-panel"
      onScroll={mark}
      className={cn(
        'min-w-0',
        side &&
          'sticky top-6 max-h-[calc(100dvh-5.5rem)] overflow-y-auto scrollbar-thin fade-edges',
      )}
    >
      <div>{children}</div>
    </div>
  );
}
