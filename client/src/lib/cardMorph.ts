/**
 * A room card that grows out of the tile it was opened from, flows into another room's card and
 * returns into its tile (#153). Same means as the page switch (`morphDom.ts`): plain shapes move, the
 * real content is there from the start and only grows in, a dead copy of the old content shrinks away.
 *
 * Opening, the layer is inside the card itself (under its content), so it works in a `<dialog>`'s top
 * layer too. Closing, the card is gone and the layer lies over the page. One room card moves at a time;
 * windows and menus (`windowMorph.ts`, #157) use the same moves side by side, with a `Pace` of their own.
 */
import { CARD_MORPH_MS, flowBoxes, type Box } from './morph';
import { bits, blurAt, deaden, gooFilter, shapeClass } from './morphDom';

export interface Look {
  /** In window coordinates. */
  box: Box;
  radius: number;
  /** A tile's status colour, over the card colour; none for a card. */
  tint?: string;
}

export interface CardShot extends Look {
  copy: HTMLElement;
  /** The whole card; `box` is the part its scroll area shows. */
  whole: Box;
  /** Below 1 when it was still growing in. */
  opacity: number;
  scrollTop: number;
  /** It was a dialog: its backdrop fades too. */
  modal: boolean;
}

interface Move {
  from: Look;
  to: Look;
  delay?: number;
}

export interface Running {
  key?: string;
  look: () => Look;
  finish: () => void;
  done: () => boolean;
}

/** What tells a window's move from a room card's. */
export interface Pace {
  ms: number;
  /** The shapes' background class. */
  fill: string;
}

/** The room card's move. */
let current: Running | undefined;
/** Every card or window that is growing right now. */
const growing = new Map<HTMLElement, Running>();

/** Ends the move of an open card or window at once. */
export const settleCard = (card: HTMLElement) => growing.get(card)?.finish();

/** The last part: the finished card or tile takes over from the shape. */
const SETTLE_MS = 160;
/** Room around the shapes for the outline and the swing. */
const PAD = 90;

const rect = (el: Element): Box => {
  const r = el.getBoundingClientRect();
  return { x: r.left, y: r.top, w: r.width, h: r.height };
};

/** Ends the running move at once in the final state. */
export function finishCardMorph() {
  current?.finish();
}

/** Where the card that is still returning into tile `key` is now. */
export const runningCard = (key: string): Look | undefined =>
  current?.key === key ? current.look() : undefined;

/** How a tile or chip looks, unless it is missing or out of sight. */
export function doorLook(el?: HTMLElement): Look | undefined {
  if (!el) return undefined;
  const box = rect(el);
  if (!box.w || box.y + box.h < 0 || box.y > window.innerHeight) return undefined;
  const style = getComputedStyle(el);
  return {
    box,
    radius: Math.min(parseFloat(style.borderTopLeftRadius) || 0, box.h / 2),
    tint: style.backgroundColor,
  };
}

/** The part of a card that the side column's own scroll area shows. */
function cardLook(card: HTMLElement): Look & { whole: Box } {
  const whole = rect(card);
  const box = { ...whole };
  const area = card instanceof HTMLDialogElement ? null : card.closest('.overflow-y-auto');
  if (area && !area.matches('main')) {
    const clip = rect(area);
    box.y = Math.max(whole.y, clip.y);
    box.h = Math.max(0, Math.min(whole.y + whole.h, clip.y + clip.h) - box.y);
  }
  return { box, whole, radius: parseFloat(getComputedStyle(card).borderTopLeftRadius) || 0 };
}

/** A picture of the open card, right before it goes. */
export function takeCard(card: HTMLElement): CardShot | undefined {
  const look = cardLook(card);
  if (!look.box.w || !look.box.h) return undefined;
  const moving = growing.get(card);
  const content = [...card.children].find((el) => !el.matches('[data-morph-layer]'));
  const opacity = moving && content ? Number(getComputedStyle(content).opacity || 1) : 1;

  const twin = card.cloneNode(true) as HTMLElement;
  const fields = 'input, textarea, select';
  const live = card.querySelectorAll<HTMLInputElement>(fields);
  twin.querySelectorAll<HTMLInputElement>(fields).forEach((el, i) => {
    el.value = live[i]!.value;
  });
  twin.querySelectorAll('[data-morph-layer], dialog').forEach((el) => el.remove());
  // Not a <dialog>: a copy of one would bring its own place and entrance
  const copy = document.createElement('div');
  copy.className = card.className;
  copy.append(...twin.childNodes);
  copy.dataset.morphShell = 'off';
  Object.assign(copy.style, {
    position: 'absolute',
    boxSizing: 'border-box',
    margin: '0',
    maxWidth: 'none',
    width: `${look.whole.w}px`,
    height: `${look.whole.h}px`,
    animation: 'none',
  });
  return {
    ...look,
    ...(moving && { box: moving.look().box }),
    copy,
    opacity,
    scrollTop: card.scrollTop,
    modal: card instanceof HTMLDialogElement,
  };
}

/** A tile-sized drop inside the card, as near to the tile as it gets: where the two part or join. */
function dropIn(card: Box, door: Look): Look {
  const near = (at: number, size: number, start: number, length: number) =>
    Math.max(start + 12, Math.min(at, start + length - size - 12));
  const { box } = door;
  return {
    ...door,
    tint: undefined,
    box: { ...box, x: near(box.x, box.w, card.x, card.w), y: near(box.y, box.h, card.y, card.h) },
  };
}

interface PlayOptions {
  host: HTMLElement;
  className: string;
  /** The first one is the card. */
  moves: Move[];
  /** What the shapes end on: they follow it when the page scrolls. */
  target?: HTMLElement;
  old?: CardShot;
  full: boolean;
  key?: string;
  /** A window; without it a room card. */
  pace?: Pace;
  onSettle?: () => void;
  onFinish?: () => void;
}

type Animate = (
  el: Element,
  frames: Keyframe[] | PropertyIndexedKeyframes,
  options?: KeyframeAnimationOptions,
) => void;

/** Draws the shapes and the old content in a new layer in `host`. */
function play(options: PlayOptions): { animate: Animate; layer: HTMLElement; move: Running } {
  const { host, moves, target, old, full, key, pace } = options;
  const ms = pace?.ms ?? CARD_MORPH_MS;
  const running: Animation[] = [];
  const timers: ReturnType<typeof setTimeout>[] = [];
  let frame = 0;
  let done = false;
  const animate: Animate = (el, frames, o) => {
    running.push(el.animate(frames, { duration: ms, fill: 'both', ...o }));
  };

  const start = target && rect(target);
  const layer = document.createElement('div');
  layer.dataset.morphLayer = 'card';
  deaden(layer);
  layer.className = `pointer-events-none fixed inset-0 ${options.className}`;
  host.prepend(layer);
  const origin = rect(layer);

  // Only the area the shapes cross goes through the filter
  const boxes = moves.flatMap((m) => [m.from.box, m.to.box]);
  const x = Math.max(-PAD, Math.min(...boxes.map((b) => b.x)) - PAD);
  const y = Math.max(-PAD, Math.min(...boxes.map((b) => b.y)) - PAD);
  const right = Math.min(window.innerWidth + PAD, Math.max(...boxes.map((b) => b.x + b.w)) + PAD);
  const bottom = Math.min(window.innerHeight + PAD, Math.max(...boxes.map((b) => b.y + b.h)) + PAD);
  const field = document.createElement('div');
  Object.assign(field.style, {
    position: 'absolute',
    left: `${x - origin.x}px`,
    top: `${y - origin.y}px`,
    width: `${Math.max(0, right - x)}px`,
    height: `${Math.max(0, bottom - y)}px`,
  });
  const plane = document.createElement('div');
  plane.className = 'absolute inset-0';
  field.append(plane);
  const filter = full ? gooFilter() : undefined;
  if (filter) {
    layer.append(filter.holder);
    field.style.filter = `url(#${filter.id})`;
  }
  layer.append(field);

  const shapes = moves.map(({ from, to, delay }) => {
    const el = document.createElement('div');
    el.dataset.morphBlob = '';
    el.className = `${shapeClass(full)} overflow-hidden ${pace?.fill ?? 'bg-surface'}`;
    animate(
      el,
      flowBoxes(from.box, to.box, { calm: full ? false : 'early', delay }).map((b) => ({
        transform: `translate(${(b.x - x).toFixed(1)}px, ${(b.y - y).toFixed(1)}px)`,
        width: `${b.w.toFixed(1)}px`,
        height: `${b.h.toFixed(1)}px`,
      })),
    );
    // A window is round on its way, also between a square sheet and a plain link
    const round = pace ? [Math.max(28, from.radius, to.radius)] : [];
    animate(el, { borderRadius: [from.radius, ...round, to.radius].map((r) => `${r}px`) });
    // The status colour washes out of the card, or comes back with the tile
    const tint = document.createElement('div');
    tint.className = 'absolute inset-0';
    tint.style.backgroundColor = to.tint ?? from.tint ?? 'transparent';
    animate(tint, {
      opacity: [from.tint ? 1 : 0, to.tint ? 0.3 : 0, to.tint ? 1 : 0],
      offset: [0, 0.5, 1],
    });
    el.append(tint);
    plane.append(el);
    return el;
  });

  if (old) {
    const view = document.createElement('div');
    Object.assign(view.style, {
      position: 'absolute',
      overflow: 'hidden',
      left: `${old.whole.x - origin.x}px`,
      top: `${Math.max(old.whole.y, old.box.y) - origin.y}px`,
      width: `${old.whole.w}px`,
      height: `${Math.min(old.whole.h, window.innerHeight)}px`,
    });
    old.copy.style.top = `${Math.min(0, old.whole.y - old.box.y)}px`;
    view.append(old.copy);
    deaden(view);
    layer.append(view);
    old.copy.scrollTop = old.scrollTop;
    if (pace) {
      // A window's words go with the shape, never beside it
      const { from, to } = moves[0]!;
      const side = (px: number) => `${Math.max(0, px).toFixed(1)}px`;
      const top = Math.max(old.whole.y, old.box.y);
      const height = Math.min(old.whole.h, window.innerHeight);
      animate(view, {
        clipPath: flowBoxes(from.box, to.box, { calm: full ? false : 'early' }).map(
          (b) =>
            `inset(${side(b.y - top)} ${side(old.whole.x + old.whole.w - b.x - b.w)} ${side(top + height - b.y - b.h)} ${side(b.x - old.whole.x)} round ${old.radius}px)`,
        ),
      });
    }
    const out = { duration: 0.28 * ms, easing: 'ease-in' };
    animate(view, { opacity: [old.opacity, 0] }, out);
    for (const bit of bits(old.copy)) animate(bit, { scale: [1, full ? 0.4 : 0.8] }, out);
  }

  const finish = () => {
    if (done) return;
    done = true;
    cancelAnimationFrame(frame);
    timers.forEach(clearTimeout);
    running.forEach((a) => a.cancel());
    layer.remove();
    options.onFinish?.();
    if (current === self) current = undefined;
    if (target && growing.get(target) === self) growing.delete(target);
  };
  const last = moves[0]!.to;
  const self: Running = {
    key,
    finish,
    done: () => done,
    look: () => ({ ...last, box: rect(shapes[0]!) }),
  };
  if (!pace) current = self;
  if (target) growing.set(target, self);

  const t0 = performance.now();
  const tick = (now: number) => {
    const t = Math.max(0, now - t0) / ms;
    if (target && start) {
      const at = rect(target);
      // Its content changed (a group folded, the window resized): the shape no longer fits
      if (Math.abs(at.w - start.w) > 1 || Math.abs(at.h - start.h) > 1) return finish();
      const share = Math.min(1, t * 2);
      plane.style.transform = `translate(${(at.x - start.x) * share}px, ${(at.y - start.y) * share}px)`;
    }
    filter?.setBlur(blurAt(Math.min(1, t)));
    frame = requestAnimationFrame(tick);
  };
  frame = requestAnimationFrame(tick);

  timers.push(
    setTimeout(() => {
      options.onSettle?.();
      animate(layer, { opacity: [1, 0] }, { duration: SETTLE_MS, easing: 'ease-in' });
    }, ms),
    setTimeout(finish, ms + SETTLE_MS),
  );
  return { animate, layer, move: self };
}

/** `card` has just opened: it grows out of `door`, or out of the card that was open before. */
export function openCard(
  card: HTMLElement,
  {
    from,
    door,
    back,
    full,
    pace,
  }: { from?: CardShot; door?: Look; back?: Look; full: boolean; pace?: Pace },
) {
  const to = cardLook(card);
  if (!to.box.w || !to.box.h) return;
  const { box } = to;
  const middle = { x: box.x + box.w / 2, y: box.y + box.h / 2, w: 0, h: 0 };
  const moves: Move[] = [{ from: from ?? door ?? { ...to, box: middle }, to }];
  if (from && full) {
    // The next room's tile joins the card, a drop of it goes home to the last one's
    if (door) moves.push({ from: door, to: dropIn(box, door) });
    if (back) moves.push({ from: dropIn(from.box, back), to: back });
  }
  const content = [...card.children];
  const grown = bits(card);
  const modal = card instanceof HTMLDialogElement;
  const mark = pace ? 'windowMorph' : 'roomMorph';
  const ms = pace?.ms ?? CARD_MORPH_MS;
  card.dataset[mark] = '';
  card.dataset.morphShell = 'off';
  const { animate } = play({
    host: card,
    className: '-z-1',
    moves,
    target: card,
    old: from,
    full,
    pace,
    onSettle: () => {
      // A window or a dialog lies over a dim or other-coloured page: it takes over at once, or two
      // half-clear surfaces would let that shine through, a dark blink (#254)
      if (pace || modal) delete card.dataset.morphShell;
      else card.dataset.morphShell = 'back';
    },
    onFinish: () => {
      delete card.dataset.morphShell;
      delete card.dataset[mark];
    },
  });

  // Without a swing the shape is there later than its words would be
  const wait = (full ? 0.22 : pace ? 0.42 : 0.3) * ms;
  for (const el of content) {
    animate(
      el,
      { opacity: [0, 1] },
      { delay: wait, duration: 0.4 * ms, easing: 'ease-out', fill: 'backwards' },
    );
  }
  grown.forEach((bit, i) =>
    animate(
      bit,
      { scale: [full ? 0.4 : 0.8, 1] },
      {
        delay: wait + Math.min(i * 20, 0.15 * ms),
        duration: 0.5 * ms,
        easing: full ? 'cubic-bezier(0.3, 1.45, 0.5, 1)' : 'ease-out',
        fill: 'backwards',
      },
    ),
  );
  if (modal && !from?.modal) {
    animate(card, { opacity: [0, 1] }, { duration: 200, pseudoElement: '::backdrop' });
  }
}

/** The card has just closed: it returns into its tile `back`, or shrinks away without one. */
export function closeCard(
  shot: CardShot,
  {
    key,
    back,
    full,
    pace,
    host = document.body,
  }: { key?: string; back?: Look; full: boolean; pace?: Pace; host?: HTMLElement },
): Running {
  const { box } = shot;
  const middle = { x: box.x + box.w / 2, y: box.y + box.h / 2, w: 0, h: 0 };
  const { animate, layer, move } = play({
    host,
    className: pace ? 'z-60' : shot.modal ? 'z-50' : 'z-30',
    moves: [{ from: shot, to: back ?? { box: middle, radius: shot.radius } }],
    old: shot,
    full,
    key,
    pace,
  });
  if (shot.modal) {
    const scrim = document.createElement('div');
    scrim.className = 'absolute inset-0 bg-scrim';
    layer.prepend(scrim);
    animate(scrim, { opacity: [1, 0] }, { duration: 0.5 * (pace?.ms ?? CARD_MORPH_MS) });
  }
  if (shot.modal || pace) return move;
  // Never over the header or the menu
  const main = document.querySelector('main');
  if (main) {
    const view = rect(main);
    layer.style.clipPath = `inset(${view.y}px ${window.innerWidth - view.x - view.w}px 0 ${view.x}px)`;
  }
  return move;
}
