/**
 * The menu card grows out of the menu button and returns into it (#171). Same means as the page switch
 * (`morphDom.ts`): plain shapes with an outline flow under the card, the real links are there from the
 * start and only grow in, so text is never blurred. One menu, so one move at a time.
 */
import { flowBoxes, MENU_MORPH_MS, type Box } from './morph';
import { blurAt, canMorph, gooFilter, shapeClass } from './morphDom';

export interface MenuParts {
  /** The button the card belongs to. */
  door: HTMLElement;
  /** Holds the card (and on a phone the dim area); positioned, hidden when closed. */
  host: HTMLElement;
  /** The card, at its place whether open or closed. */
  card: HTMLElement;
  /** Desktop: `host`'s width is what the page makes room for. */
  pushes: boolean;
  /** Phone: the dim area. */
  scrim?: HTMLElement | null;
}

interface Running {
  /** The shape as it is now, in window coordinates. */
  shape: () => Box;
  finish: () => void;
}

let current: Running | undefined;

/** The last part: the shape's outline and shadow fade out under the finished card. */
const SETTLE_MS = 160;
/** Room around the shapes for the outline and the swing. */
const PAD = 60;
/** The card sits at the window's edge: its shape reaches past it, so no outline shows there. */
const BLEED = 24;
/** A link sets off this much later than the one before it (share of the whole time). */
const STEP = 0.045;

const rect = (el: Element): Box => {
  const r = el.getBoundingClientRect();
  return { x: r.left, y: r.top, w: r.width, h: r.height };
};

/** Ends the running move at once in the final state. */
export function finishMenuMorph() {
  current?.finish();
}

/** Call right after the menu's state changed; a move cut short goes on from where it is. */
export function playMenu(
  { door, host, card, pushes, scrim }: MenuParts,
  { open, full }: { open: boolean; full: boolean },
) {
  // ---- where everything is, before the last move is ended ----
  const links = [...card.querySelectorAll<HTMLElement>('nav > *')];
  const looks = links.map((el) => {
    const { opacity, translate, scale } = getComputedStyle(el);
    return { opacity, translate, scale };
  });
  const cut = current?.shape();
  // Without a running move both already have their new values
  const place = rect(card);
  const width = cut ? rect(host).w : open ? 0 : place.w;
  const dim = cut && scrim ? getComputedStyle(scrim).opacity : open ? 0 : 1;
  finishMenuMorph();
  if (!canMorph()) return;

  const button = rect(door);
  if (!button.w || !place.w) return;
  const body: Box = { ...place, x: place.x - BLEED, w: place.w + BLEED };
  const from = cut ?? (open ? button : body);
  const to = open ? body : button;

  const running: Animation[] = [];
  const timers: ReturnType<typeof setTimeout>[] = [];
  let frame = 0;
  const animate = (
    el: Element,
    frames: Keyframe[] | PropertyIndexedKeyframes,
    options?: KeyframeAnimationOptions,
  ) => {
    running.push(el.animate(frames, { duration: MENU_MORPH_MS, fill: 'both', ...options }));
  };

  // ---- the shapes, under the card ----
  const layer = document.createElement('div');
  layer.dataset.morphLayer = 'menu';
  layer.setAttribute('aria-hidden', 'true');
  layer.className = 'pointer-events-none absolute';
  const x = Math.min(button.x, body.x) - PAD;
  const y = Math.min(button.y, body.y) - PAD;
  const origin = rect(host);
  Object.assign(layer.style, {
    left: `${x - origin.x}px`,
    top: `${y - origin.y}px`,
    width: `${Math.max(button.x + button.w, body.x + body.w) + PAD - x}px`,
    height: `${Math.max(button.y + button.h, body.y + body.h) + PAD - y}px`,
  });
  const field = document.createElement('div');
  field.className = 'absolute inset-0';
  const filter = full ? gooFilter() : undefined;
  if (filter) {
    layer.append(filter.holder);
    field.style.filter = `url(#${filter.id})`;
  }
  layer.append(field);

  const radius = parseFloat(getComputedStyle(card).borderTopRightRadius) || 0;
  const round = button.h / 2;
  const blob = (boxes: Box[]) => {
    const el = document.createElement('div');
    el.dataset.morphBlob = '';
    el.className = `${shapeClass(full)} bg-surface`;
    animate(
      el,
      boxes.map((b) => ({
        transform: `translate(${(b.x - x).toFixed(1)}px, ${(b.y - y).toFixed(1)}px)`,
        width: `${b.w.toFixed(1)}px`,
        height: `${b.h.toFixed(1)}px`,
      })),
    );
    field.append(el);
    return el;
  };
  const boxes = flowBoxes(from, to);
  const shape = blob(boxes);
  animate(shape, {
    borderRadius: open ? [`${round}px`, `${radius}px`] : [`${radius}px`, `${round}px`],
  });
  if (full) {
    // A drop at the button that the card tears itself off from, or that catches it
    const dot = { x: button.x + button.w / 2, y: button.y + button.h / 2, w: 0, h: 0 };
    const drop = blob(open ? flowBoxes(button, dot, { calm: true }) : flowBoxes(dot, button));
    drop.style.borderRadius = `${round}px`;
  }

  // ---- the card, the links and the page ----
  // The button stays above the shape; the card has no box of its own while the shape stands in
  door.dataset.menuDoor = '';
  card.dataset.morphShell = 'off';
  if (!open) {
    // The links go with the shape, never beside it. Not on opening: a clip would swallow early taps
    const inset = (px: number) => `${Math.max(0, px).toFixed(1)}px`;
    animate(card, {
      clipPath: boxes.map(
        (b) =>
          `inset(${inset(b.y - place.y)} ${inset(place.x + place.w - b.x - b.w)} ${inset(place.y + place.h - b.y - b.h)} ${inset(b.x - place.x)} round ${radius}px)`,
      ),
    });
  }
  animate(host, { visibility: ['visible', 'visible'] });
  if (scrim) animate(scrim, { opacity: [Number(dim), open ? 1 : 0] }, { easing: 'ease-out' });
  if (pushes) {
    animate(
      host,
      { width: [`${width}px`, `${open ? place.w : 0}px`] },
      { easing: 'cubic-bezier(0.3, 0, 0.2, 1)', duration: 0.85 * MENU_MORPH_MS },
    );
  }
  const away = { opacity: '0', translate: '-24px -20px', scale: full ? '0.5' : '0.8' };
  const home = { opacity: '1', translate: '0px 0px', scale: '1' };
  links.forEach((el, i) => {
    const start = cut ? looks[i]! : open ? away : home;
    // Opening, the first link leads; closing, the last one, as the card's bottom edge comes up
    const wait = Math.min((open ? i : links.length - 1 - i) * STEP, 0.36) * MENU_MORPH_MS;
    if (open) {
      animate(el, [start, home], {
        delay: cut ? 0 : 0.18 * MENU_MORPH_MS + wait,
        duration: 0.5 * MENU_MORPH_MS,
        easing: 'cubic-bezier(0.3, 1.4, 0.5, 1)',
      });
    } else {
      animate(el, [start, away], {
        delay: cut ? 0 : wait * 0.5,
        duration: 0.32 * MENU_MORPH_MS,
        easing: 'ease-in',
      });
    }
  });

  card.before(layer);

  if (filter) {
    const t0 = performance.now();
    const tick = (now: number) => {
      const t = Math.max(0, now - t0) / MENU_MORPH_MS;
      filter.setBlur(blurAt(Math.min(1, t)));
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
  }

  const finish = () => {
    if (current !== self) return;
    current = undefined;
    cancelAnimationFrame(frame);
    timers.forEach(clearTimeout);
    window.removeEventListener('resize', finish);
    running.forEach((a) => a.cancel());
    layer.remove();
    delete door.dataset.menuDoor;
    delete card.dataset.morphShell;
  };
  const self: Running = { finish, shape: () => rect(shape) };
  current = self;
  window.addEventListener('resize', finish);

  timers.push(
    setTimeout(() => {
      // At once, no cross-fade: two half-clear surfaces let the dim area through, a dark blink (#251)
      if (open) delete card.dataset.morphShell;
      animate(layer, { opacity: [1, 0] }, { duration: SETTLE_MS, easing: 'ease-in' });
    }, MENU_MORPH_MS),
    setTimeout(finish, MENU_MORPH_MS + SETTLE_MS),
  );
}
