import {
  useEffect,
  useId,
  useRef,
  type ButtonHTMLAttributes,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import { cn } from '@/lib/cn';
import { glideTo } from '@/lib/glide';
import { useSideFade } from '@/lib/useSideFade';
import { TabMorph } from './TabMorph';

export interface TabItem {
  value: string;
  label: ReactNode;
  content: ReactNode;
  /** Extra props for the tab button (e.g. drop-target handlers); `className` is merged. */
  tabProps?: ButtonHTMLAttributes<HTMLButtonElement>;
}

export interface TabsProps {
  items: TabItem[];
  value: string;
  onValueChange: (value: string) => void;
  className?: string;
  /** Accessible name of the tab strip. */
  label?: string;
  /** Classes for the tab strip (e.g. `flex overflow-x-auto` for many tabs). */
  listClassName?: string;
  /** Shown on the right of the tab strip's row (wraps under it on narrow screens). */
  aside?: ReactNode;
  /** Classes for each tab panel (default `pt-4`). */
  panelClassName?: string;
}

/** Controlled tabs with roving focus (arrow keys) per WAI-ARIA tabs pattern. Another tab's content grows out of the old one (`TabMorph`). */
export function Tabs({
  items,
  value,
  onValueChange,
  className,
  label,
  listClassName,
  aside,
  panelClassName = 'pt-4',
}: TabsProps) {
  const id = useId();
  const listRef = useRef<HTMLDivElement>(null);
  useSideFade(listRef);

  // Many tabs: the open one glides into view, no further than needed (it may be under a drag)
  useEffect(() => {
    const list = listRef.current!;
    const tab = list.querySelector<HTMLElement>('[aria-selected="true"]');
    if (!tab || list.scrollWidth <= list.clientWidth) return;
    const [edges, box] = [list.getBoundingClientRect(), tab.getBoundingClientRect()];
    const [left, right] = [box.left - edges.left - 24, box.right - edges.right + 24];
    if (left < 0) glideTo(list, list.scrollLeft + left);
    else if (right > 0) glideTo(list, list.scrollLeft + Math.min(left, right));
  }, [value]);

  const onKeyDown = (e: KeyboardEvent) => {
    const idx = items.findIndex((i) => i.value === value);
    const delta = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!delta) return;
    const next = items[(idx + delta + items.length) % items.length]!;
    onValueChange(next.value);
    listRef.current?.querySelector<HTMLButtonElement>(`[data-value="${next.value}"]`)?.focus();
  };

  const panels = useRef(new Map<string, HTMLElement>());
  const setPanel = (tab: string) => (el: HTMLElement | null) => {
    if (el) panels.current.set(tab, el);
    else panels.current.delete(tab);
  };

  return (
    <div className={className}>
      <div
        className={
          aside ? 'flex flex-wrap items-center justify-between gap-x-4 gap-y-2' : undefined
        }
      >
        <div
          ref={listRef}
          role="tablist"
          data-morph="bar"
          aria-label={label}
          onKeyDown={onKeyDown}
          className={cn(
            'inline-flex gap-1 rounded-full bg-surface-2 p-1 fade-sides',
            listClassName,
          )}
        >
          {items.map((item) => {
            const active = item.value === value;
            return (
              <button
                {...item.tabProps}
                key={item.value}
                type="button"
                role="tab"
                id={`${id}-tab-${item.value}`}
                aria-selected={active}
                aria-controls={`${id}-panel-${item.value}`}
                tabIndex={active ? 0 : -1}
                data-value={item.value}
                onClick={() => onValueChange(item.value)}
                className={cn(
                  'focus-ring cursor-pointer rounded-full px-3 py-1.5 text-sm font-medium transition-colors',
                  active ? 'bg-surface text-fg shadow-card' : 'text-fg-muted hover:text-fg',
                  item.tabProps?.className,
                )}
              >
                {item.label}
              </button>
            );
          })}
        </div>
        {aside}
      </div>
      <TabMorph value={value} panels={panels}>
        {items.map((item) => (
          <div
            key={item.value}
            ref={setPanel(item.value)}
            role="tabpanel"
            id={`${id}-panel-${item.value}`}
            aria-labelledby={`${id}-tab-${item.value}`}
            hidden={item.value !== value}
            className={panelClassName}
          >
            {item.value === value && item.content}
          </div>
        ))}
      </TabMorph>
    </div>
  );
}
