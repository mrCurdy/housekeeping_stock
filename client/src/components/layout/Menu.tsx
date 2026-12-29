import { useEffect, useLayoutEffect, useRef, type ReactNode, type RefObject } from 'react';
import { cn } from '@/lib/cn';
import { finishMenuMorph, playMenu } from '@/lib/menuMorph';

interface MenuProps {
  open: boolean;
  desktop: boolean;
  /** The menu button: the card grows out of it and returns into it. */
  door: RefObject<HTMLElement | null>;
  /** A click on the phone's dim area. */
  onClose: () => void;
  children: ReactNode;
}

/**
 * The menu card: beside the page on desktop, over it on a phone, always below the header. It stays
 * mounted; `inert` + `invisible` keep a closed one out of reach at once, while `lib/menuMorph.ts` still
 * shows it returning into the button. Only a change of `open` moves, never the first render. Give it a
 * `key` per layout.
 */
export function Menu({ open, desktop, door, onClose, children }: MenuProps) {
  const host = useRef<HTMLDivElement>(null);
  const card = useRef<HTMLElement>(null);
  const scrim = useRef<HTMLDivElement>(null);
  const shown = useRef(open);

  useLayoutEffect(() => {
    if (shown.current === open) return;
    shown.current = open;
    if (!door.current || !host.current || !card.current) return;
    playMenu(
      {
        door: door.current,
        host: host.current,
        card: card.current,
        pushes: desktop,
        scrim: scrim.current,
      },
      { open, full: desktop },
    );
  }, [open, desktop, door]);
  useEffect(() => finishMenuMorph, []);

  return (
    <div
      ref={host}
      inert={!open}
      // The phone's menu lies over the page (the game pauses)
      data-overlay={(!desktop && open) || undefined}
      // For tools that don't know `inert`
      aria-hidden={!open || undefined}
      className={cn(
        desktop
          ? 'relative z-20 shrink-0'
          : 'fixed inset-x-0 top-14 bottom-0 z-40 mt-[env(safe-area-inset-top)]',
        desktop && (open ? 'w-56' : 'w-0'),
        !open && 'pointer-events-none invisible',
      )}
    >
      {!desktop && (
        <div
          ref={scrim}
          className={cn('absolute inset-0 bg-scrim', !open && 'opacity-0')}
          onClick={onClose}
        />
      )}
      <aside
        ref={card}
        className="absolute top-0 left-0 max-h-[calc(100%-env(safe-area-inset-bottom))] w-56 overflow-y-auto overscroll-contain scrollbar-thin rounded-r-lg bg-surface max-md:left-[env(safe-area-inset-left)]"
      >
        {children}
      </aside>
    </div>
  );
}
