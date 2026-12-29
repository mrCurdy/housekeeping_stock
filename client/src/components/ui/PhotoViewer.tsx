import { X } from 'lucide-react';
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent,
} from 'react';
import { createPortal } from 'react-dom';
import { useI18n } from '@/context/I18nContext';
import { cn } from '@/lib/cn';
import { TurnText } from './PageTurn';
import { WindowMorph } from './WindowMorph';

export interface PhotoViewerPhoto {
  id: string;
  /** Shown until the full image has loaded */
  thumb: string;
  full: string;
  caption?: string;
}

export interface PhotoViewerProps {
  photos: PhotoViewerPhoto[];
  /** The photo to open first (default 0) */
  index?: number;
  onClose: () => void;
  /** Accessible name of the overlay (default: the Photos text) */
  label?: string;
}

const MAX_ZOOM = 4;
const DOUBLE_ZOOM = 2.5;
const HISTORY_KEY = 'fomkaPhotoViewer';

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

interface PointerPoint {
  x: number;
  y: number;
}

type GestureKind = 'none' | 'swipe' | 'pan' | 'pinch';

interface Gesture {
  kind: GestureKind;
  startX: number;
  startY: number;
  lastX: number;
  lastY: number;
  startPanX: number;
  startPanY: number;
  startZoom: number;
  pinchDist: number;
  pinchMidX: number;
  pinchMidY: number;
  moved: boolean;
}

const emptyGesture = (): Gesture => ({
  kind: 'none',
  startX: 0,
  startY: 0,
  lastX: 0,
  lastY: 0,
  startPanX: 0,
  startPanY: 0,
  startZoom: 1,
  pinchDist: 1,
  pinchMidX: 0,
  pinchMidY: 0,
  moved: false,
});

/**
 * Full-screen photo viewer for the guides (phone first): swipe left/right, pinch zoom 1–4×,
 * double-tap 1× ↔ 2.5× at the tap point, pan when zoomed, swipe down to close at 1×, tap toggles
 * the top bar and caption. Shows the thumbnail until the full photo loads and preloads the
 * neighbours. Desktop: arrow keys and Esc. One history entry is pushed so the phone's back
 * gesture closes it. Pointer events only, no library.
 */
export function PhotoViewer({ photos, index: initial = 0, onClose, label }: PhotoViewerProps) {
  const { t } = useI18n();
  const count = photos.length;
  const [index, setIndex] = useState(() => clamp(initial, 0, Math.max(0, count - 1)));
  const [chrome, setChrome] = useState(true);
  const [view, setView] = useState({ zoom: 1, x: 0, y: 0 });
  const [drag, setDrag] = useState({ dx: 0, dy: 0 });
  const [interacting, setInteracting] = useState(false);
  const [loaded, setLoaded] = useState<Record<string, boolean>>({});
  // An open `<dialog>` is in the browser's top layer: only its own content can be above it.
  const [host] = useState(
    () => [...document.querySelectorAll('dialog[open]')].at(-1) ?? document.body,
  );
  const rootRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);
  const pointers = useRef(new Map<number, PointerPoint>());
  const gesture = useRef<Gesture>(emptyGesture());
  const lastTap = useRef<{ time: number; x: number; y: number } | null>(null);
  const onCloseRef = useRef(onClose);
  const pushedRef = useRef(false);
  const closingRef = useRef(false);
  const mountedRef = useRef(false);
  const current = clamp(index, 0, Math.max(0, count - 1));

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  // One history entry so the phone's back gesture (and the browser Back) closes the viewer.
  useEffect(() => {
    mountedRef.current = true;
    // StrictMode runs this twice (`npm run dev`): the second run keeps the first one's entry.
    if (!window.history.state?.[HISTORY_KEY]) {
      window.history.pushState({ ...window.history.state, [HISTORY_KEY]: true }, '');
    }
    pushedRef.current = true;
    const onPop = () => {
      if (!pushedRef.current) return;
      pushedRef.current = false;
      closingRef.current = true;
      onCloseRef.current();
    };
    window.addEventListener('popstate', onPop);
    return () => {
      window.removeEventListener('popstate', onPop);
      mountedRef.current = false;
      // A moment later: only a real unmount takes the entry back, not StrictMode's rehearsal.
      queueMicrotask(() => {
        if (mountedRef.current || !pushedRef.current) return;
        pushedRef.current = false;
        if (window.history.state?.[HISTORY_KEY]) window.history.back();
      });
    };
  }, []);

  const goTo = useCallback(
    (next: number) => {
      setView({ zoom: 1, x: 0, y: 0 });
      setDrag({ dx: 0, dy: 0 });
      setIndex(clamp(next, 0, Math.max(0, count - 1)));
    },
    [count],
  );

  const requestClose = useCallback(() => {
    if (closingRef.current) return;
    closingRef.current = true;
    if (pushedRef.current && window.history.state?.[HISTORY_KEY]) {
      pushedRef.current = false;
      window.history.back();
    }
    onCloseRef.current();
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        requestClose();
      } else if (e.key === 'ArrowRight') {
        goTo(current + 1);
      } else if (e.key === 'ArrowLeft') {
        goTo(current - 1);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [current, goTo, requestClose]);

  // Preload the neighbours' full images.
  useEffect(() => {
    for (const i of [index - 1, index + 1]) {
      const photo = photos[i];
      if (!photo) continue;
      const img = new Image();
      img.src = photo.full;
    }
  }, [index, photos]);

  const clampView = useCallback((x: number, y: number, zoom: number) => {
    const stage = stageRef.current;
    const img = imgRef.current;
    const stageW = stage?.clientWidth ?? 0;
    const stageH = stage?.clientHeight ?? 0;
    const imgW = (img?.clientWidth ?? 0) * zoom;
    const imgH = (img?.clientHeight ?? 0) * zoom;
    const maxX = Math.max(0, (imgW - stageW) / 2);
    const maxY = Math.max(0, (imgH - stageH) / 2);
    return { x: clamp(x, -maxX, maxX), y: clamp(y, -maxY, maxY) };
  }, []);

  const twoPointers = (): [PointerPoint, PointerPoint] | null => {
    const pts = [...pointers.current.values()];
    return pts.length >= 2 ? [pts[0]!, pts[1]!] : null;
  };

  const toggleZoom = (clientX: number, clientY: number) => {
    if (view.zoom > 1.01) {
      setView({ zoom: 1, x: 0, y: 0 });
      return;
    }
    const rect = stageRef.current?.getBoundingClientRect();
    const px = rect ? clientX - (rect.left + rect.width / 2) : 0;
    const py = rect ? clientY - (rect.top + rect.height / 2) : 0;
    const zoom = DOUBLE_ZOOM;
    const pan = clampView(px * (1 - zoom), py * (1 - zoom), zoom);
    setView({ zoom, x: pan.x, y: pan.y });
  };

  const handleTap = (x: number, y: number) => {
    const now = performance.now();
    const prev = lastTap.current;
    const isDouble = !!prev && now - prev.time < 320 && Math.hypot(x - prev.x, y - prev.y) < 32;
    // The first tap toggled the bars; a double tap toggles them back while it zooms.
    setChrome((visible) => !visible);
    if (isDouble) {
      lastTap.current = null;
      toggleZoom(x, y);
    } else {
      lastTap.current = { time: now, x, y };
    }
  };

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (count === 0) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const stage = stageRef.current;
    if (!stage) return;
    stage.setPointerCapture?.(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const g = gesture.current;
    if (pointers.current.size === 1) {
      g.kind = view.zoom > 1 ? 'pan' : 'swipe';
      g.startX = e.clientX;
      g.startY = e.clientY;
      g.lastX = e.clientX;
      g.lastY = e.clientY;
      g.startPanX = view.x;
      g.startPanY = view.y;
      g.startZoom = view.zoom;
      g.moved = false;
      setInteracting(true);
    } else if (pointers.current.size === 2) {
      const pair = twoPointers();
      if (!pair) return;
      const [a, b] = pair;
      const rect = stage.getBoundingClientRect();
      g.kind = 'pinch';
      g.moved = true;
      g.pinchDist = Math.hypot(a.x - b.x, a.y - b.y) || 1;
      g.startZoom = view.zoom;
      g.startPanX = view.x;
      g.startPanY = view.y;
      g.pinchMidX = (a.x + b.x) / 2 - (rect.left + rect.width / 2);
      g.pinchMidY = (a.y + b.y) / 2 - (rect.top + rect.height / 2);
      g.lastX = e.clientX;
      g.lastY = e.clientY;
      setDrag({ dx: 0, dy: 0 });
    }
  };

  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!pointers.current.has(e.pointerId)) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const g = gesture.current;
    const stage = stageRef.current;
    const rect = stage?.getBoundingClientRect();
    if (pointers.current.size >= 2 && g.kind === 'pinch') {
      const pair = twoPointers();
      if (!pair || !rect) return;
      const [a, b] = pair;
      const dist = Math.hypot(a.x - b.x, a.y - b.y) || 1;
      const zoom = clamp(g.startZoom * (dist / g.pinchDist), 1, MAX_ZOOM);
      const midX = (a.x + b.x) / 2 - (rect.left + rect.width / 2);
      const midY = (a.y + b.y) / 2 - (rect.top + rect.height / 2);
      // Keep the image point under the starting midpoint under the current midpoint.
      const anchorX = (g.pinchMidX - g.startPanX) / g.startZoom;
      const anchorY = (g.pinchMidY - g.startPanY) / g.startZoom;
      const pan = clampView(midX - anchorX * zoom, midY - anchorY * zoom, zoom);
      setView({ zoom, ...pan });
      return;
    }
    const dx = e.clientX - g.startX;
    const dy = e.clientY - g.startY;
    g.lastX = e.clientX;
    g.lastY = e.clientY;
    if (Math.hypot(dx, dy) > 8) g.moved = true;
    if (g.kind === 'pan') {
      const pan = clampView(g.startPanX + dx, g.startPanY + dy, view.zoom);
      setView({ zoom: view.zoom, ...pan });
    } else if (g.kind === 'swipe') {
      if (Math.abs(dy) > Math.abs(dx)) {
        setDrag({ dx: 0, dy: dy > 0 ? Math.min(dy, rect?.height || 800) : 0 });
      } else {
        const edge = (current === 0 && dx > 0) || (current === count - 1 && dx < 0);
        setDrag({ dx: edge ? dx * 0.3 : dx, dy: 0 });
      }
    }
  };

  const endPointer = (e: PointerEvent<HTMLDivElement>, cancelled: boolean) => {
    if (!pointers.current.has(e.pointerId)) return;
    pointers.current.delete(e.pointerId);
    const g = gesture.current;
    if (pointers.current.size > 0) {
      // One finger lifted from a pinch: continue with the remaining pointer.
      if (g.kind === 'pinch') {
        const rest = [...pointers.current.values()][0]!;
        g.kind = view.zoom > 1 ? 'pan' : 'swipe';
        g.startX = rest.x;
        g.startY = rest.y;
        g.lastX = rest.x;
        g.lastY = rest.y;
        g.startPanX = view.x;
        g.startPanY = view.y;
        g.startZoom = view.zoom;
        g.moved = true;
        setDrag({ dx: 0, dy: 0 });
      }
      return;
    }
    setInteracting(false);
    setDrag({ dx: 0, dy: 0 });
    const endX = Number.isFinite(e.clientX) ? e.clientX : g.lastX;
    const endY = Number.isFinite(e.clientY) ? e.clientY : g.lastY;
    const dx = endX - g.startX;
    const dy = endY - g.startY;
    if (!cancelled && g.kind === 'swipe') {
      const rect = stageRef.current?.getBoundingClientRect();
      const width = rect?.width || window.innerWidth || 400;
      const height = rect?.height || window.innerHeight || 800;
      const absX = Math.abs(dx);
      const absY = Math.abs(dy);
      if (absY > absX && dy > Math.min(120, height * 0.15)) {
        requestClose();
      } else if (absX > Math.max(60, Math.min(100, width * 0.2)) && absX > absY) {
        if (dx < 0 && current < count - 1) goTo(current + 1);
        else if (dx > 0 && current > 0) goTo(current - 1);
      } else if (!g.moved) {
        handleTap(endX, endY);
      }
    }
    g.kind = 'none';
  };

  if (count === 0) return null;
  const photo = photos[current]!;
  const visible: number[] = [current - 1, current, current + 1].filter((i) => i >= 0 && i < count);
  const trackStyle: CSSProperties = {
    transform: `translate3d(calc(${-current * 100}% + ${drag.dx}px), ${drag.dy}px, 0)`,
  };

  return createPortal(
    <WindowMorph open target={rootRef} fill="bg-viewer-bg">
      <div
        ref={rootRef}
        role="dialog"
        aria-modal="true"
        aria-label={label ?? t.guides.viewer}
        className="fixed inset-0 z-50 flex touch-none select-none flex-col p-safe bg-viewer-bg text-viewer-fg"
      >
        <div
          ref={stageRef}
          className="relative h-full w-full touch-none select-none overflow-hidden"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={(e) => endPointer(e, false)}
          onPointerCancel={(e) => endPointer(e, true)}
        >
          <div
            className={cn(
              'absolute inset-0',
              !interacting &&
                'motion-safe:transition-transform motion-safe:duration-500 motion-safe:ease-menu',
            )}
            style={trackStyle}
          >
            {visible.map((i) => {
              const item = photos[i]!;
              const active = i === current;
              return (
                <div
                  key={item.id}
                  className="absolute inset-0 flex items-center justify-center"
                  style={{ left: `${i * 100}%` }}
                  aria-hidden={!active}
                >
                  <div
                    className={cn(
                      'relative flex h-full w-full items-center justify-center',
                      active &&
                        !interacting &&
                        'motion-safe:transition-transform motion-safe:duration-200',
                    )}
                    style={
                      active
                        ? {
                            transform: `translate3d(${view.x}px, ${view.y}px, 0) scale(${view.zoom})`,
                          }
                        : undefined
                    }
                  >
                    <img
                      src={item.thumb}
                      alt=""
                      aria-hidden
                      draggable={false}
                      className="absolute inset-0 m-auto max-h-full max-w-full select-none object-contain"
                    />
                    <img
                      ref={active ? imgRef : undefined}
                      src={item.full}
                      alt={active ? (item.caption ?? '') : ''}
                      draggable={false}
                      onLoad={() =>
                        setLoaded((prev) =>
                          prev[item.full] ? prev : { ...prev, [item.full]: true },
                        )
                      }
                      className={cn(
                        'max-h-full max-w-full select-none object-contain motion-safe:transition-opacity motion-safe:duration-200',
                        loaded[item.full] ? 'opacity-100' : 'opacity-0',
                      )}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div
          aria-hidden={!chrome}
          className={cn(
            'pointer-events-none absolute inset-x-0 top-0 z-10 flex items-center justify-between gap-3 bg-linear-to-b from-viewer-bg/80 to-transparent px-3 pt-3 pb-8 motion-safe:transition-opacity motion-safe:duration-200',
            chrome ? 'opacity-100' : 'opacity-0',
          )}
        >
          <span className="w-11" aria-hidden />
          <span className="rounded-full bg-viewer-bg/60 px-3 py-1 text-sm font-medium tabular-nums">
            {current + 1} / {count}
          </span>
          <button
            type="button"
            onClick={requestClose}
            aria-label={t.common.close}
            tabIndex={chrome ? 0 : -1}
            className={cn(
              'focus-ring flex h-11 w-11 items-center justify-center rounded-full bg-viewer-bg/60 text-viewer-fg',
              chrome ? 'pointer-events-auto' : 'pointer-events-none',
            )}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {photo.caption && (
          <div
            aria-hidden={!chrome}
            className={cn(
              'pointer-events-none absolute inset-x-0 bottom-0 z-10 bg-linear-to-t from-viewer-bg/80 to-transparent px-4 pt-10 pb-[max(1rem,env(safe-area-inset-bottom))] text-center motion-safe:transition-opacity motion-safe:duration-200',
              chrome ? 'opacity-100' : 'opacity-0',
            )}
          >
            <div className="mx-auto max-w-2xl text-sm text-viewer-fg">
              <TurnText at={current}>{photo.caption}</TurnText>
            </div>
          </div>
        )}
      </div>
    </WindowMorph>,
    host,
  );
}
