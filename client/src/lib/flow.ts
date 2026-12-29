/**
 * The living page (#156): after any change inside it, whatever moved travels to its new place, what is
 * new grows in, what is gone shrinks away as a dead copy, a card's box flows to its new size, and the
 * mark of a pressed toggle or tab flows to the chosen one.
 *
 * One `Flow` watches the whole page (`PageMorph` owns it), so pages do nothing for it. A piece is a card,
 * its direct parts, the blocks around the cards, a list item and a table row. For the rest:
 *
 *   data-flow            this element is a piece too; `data-flow="fold"`: it unrolls (an opened panel)
 *   data-flow-id="…"     the same thing when React builds it anew in another list: it travels there
 *   data-flow-own        its cards are moved by somebody else (`RoomMorph`)
 *
 * Positions are the layout's own (`offsetTop`), so scrolling and running moves don't disturb them. A
 * piece moves only relative to the piece it sits in.
 */
import { CARD_MORPH_MS, flowBoxes, PILL_MS, type Box } from './morph';
import { canMorph, deaden } from './morphDom';

interface Place extends Box {
  /** The dialog it is in, or the page: what its position is measured from. */
  host: HTMLElement;
  /** The piece it sits in. */
  frame?: HTMLElement;
  parent: HTMLElement | null;
  /** Another mover's: only a frame for what is inside. */
  own: boolean;
}

type Offset = { x: number; y: number };

const CARD = '[data-morph="card"]';
const PIECES = `li, tbody > tr, [data-flow], ${CARD}, ${CARD} > *`;
const SKIP = 'dialog, canvas, script, .fixed, [data-flow="off"]';
/** A full-screen sheet inside a page or a dialog: `WindowMorph` moves it as a whole (#157). */
const WINDOW = '.fixed[role="dialog"]';
/** What the movers themselves put into the page. */
const LAYERS = '[data-flow-gone], [data-reflow-gone], [data-morph-layer], [data-flow-pill]';
/** More than this at once and the rest is simply there. */
const MAX_MOVES = 80;

const SWING = 'cubic-bezier(0.3, 1.25, 0.4, 1)';
const CALM = 'cubic-bezier(0.22, 1, 0.36, 1)';

/** The offset in a drag's inline style: "transform: translate(3px, 4px)" or "translateY(4px)". */
export function dragOffset(style: string | null): Offset | undefined {
  const [, axis, a, b] = /translate(Y?)\((-?[\d.]+)px(?:, (-?[\d.]+)px)?\)/.exec(style ?? '') ?? [];
  if (a === undefined) return undefined;
  return axis ? { x: 0, y: Number(a) } : { x: Number(a), y: Number(b ?? 0) };
}

const translateOf = (el: Element): Offset => {
  const [x = 0, y = 0] = getComputedStyle(el)
    .translate.split(' ')
    .map((v) => parseFloat(v) || 0);
  return { x, y };
};

function offsetIn(el: HTMLElement, host: HTMLElement): Offset {
  const at = { x: 0, y: 0 };
  let node: HTMLElement | null = el;
  while (node && node !== host) {
    at.x += node.offsetLeft;
    at.y += node.offsetTop;
    const up: Element | null = node.offsetParent;
    node = up instanceof HTMLElement ? up : null;
    if (node && node !== host) {
      at.x += node.clientLeft;
      at.y += node.clientTop;
    }
  }
  return at;
}

const running = new Set<Flow>();

/** Somebody else animates the coming change inside `area`: call before it. */
export const quietFlow = (area: Element | null | undefined) => {
  if (area) running.forEach((flow) => flow.quiet(area));
};

export class Flow {
  private places?: Map<HTMLElement, Place>;
  private travels = new Map<HTMLElement, Animation>();
  private shapes = new Map<HTMLElement, Animation>();
  private grows = new Map<HTMLElement, Animation>();
  private gone = new Set<HTMLElement>();
  private pills = new Map<Element, { shape: HTMLElement; end: () => void }>();
  private muted = new Set<Element>();
  private areas: Element[] = [];
  private dragging = false;
  private watcher: MutationObserver;
  private sizes?: ResizeObserver;

  constructor(
    private root: HTMLElement,
    /** Not on a phone: swings and card shapes. */
    private full: () => boolean,
  ) {
    this.watcher = new MutationObserver((records) => this.onChange(records));
    this.watcher.observe(root, {
      subtree: true,
      childList: true,
      attributeOldValue: true,
      attributeFilter: ['style', 'hidden', 'open', 'aria-pressed', 'aria-selected'],
    });
    if (typeof ResizeObserver === 'function') {
      // The window, the menu, a loaded picture: only the new places, nothing plays
      this.sizes = new ResizeObserver(() => this.look());
      this.sizes.observe(root);
    }
    root.addEventListener('pointerdown', this.onGrip, true);
    root.addEventListener('dragstart', this.onDragStart, true);
    document.addEventListener('drop', this.onDragEnd, true);
    document.addEventListener('dragend', this.onDragEnd, true);
    this.look();
    running.add(this);
  }

  /** A sortable list measures its rows when a grip is taken: they must be in place. */
  private onGrip = (e: Event) => {
    if (e.target instanceof Element && e.target.closest('[data-grip]')) this.stop(this.root);
  };
  /** Drop targets stay where they are while something is dragged over them. */
  private onDragStart = () => {
    this.dragging = true;
  };
  private onDragEnd = () => {
    this.dragging = false;
  };

  quiet(area: Element) {
    this.stop(area);
    this.areas.push(area);
    for (const el of this.places?.keys() ?? []) if (area.contains(el)) this.muted.add(el);
  }

  private look() {
    this.places = canMorph() ? this.read() : undefined;
  }

  private read() {
    const { root } = this;
    const found = new Set(root.querySelectorAll<HTMLElement>(PIECES));
    const add = (parent: Element) => {
      for (const el of parent.children) if (el instanceof HTMLElement) found.add(el);
    };
    // The blocks around the cards, up to the page
    const seen = new Set<Element>([root]);
    add(root);
    for (const card of root.querySelectorAll(CARD)) {
      if (card.closest(`[data-flow-own], ${WINDOW}`)) continue;
      for (let p = card.parentElement; p && !seen.has(p); p = p.parentElement) {
        seen.add(p);
        add(p);
      }
    }
    const places = new Map<HTMLElement, Place>();
    for (const el of found) {
      if (el.matches(SKIP) || el.closest(`[inert], ${WINDOW}`)) continue;
      const w = el.offsetWidth;
      const h = el.offsetHeight;
      if (!w && !h) continue; // folded away
      const area = el.parentElement?.closest('[data-flow-own]');
      const own = !!area && !el.matches('li, tr, [data-flow]');
      if (own && !el.matches(CARD)) continue;
      const host = el.closest('dialog') ?? root;
      places.set(el, { ...offsetIn(el, host), w, h, host, parent: el.parentElement, own });
    }
    for (const [el, place] of places) {
      let up = el.parentElement;
      while (up && up !== place.host && !places.has(up)) up = up.parentElement;
      if (up && up !== place.host) place.frame = up;
    }
    return places;
  }

  private onChange(records: MutationRecord[]) {
    if (!canMorph()) {
      this.places = undefined;
      this.areas = [];
      this.muted.clear();
      return;
    }
    let changed = false;
    const dropped = new Map<HTMLElement, Offset>();
    const marks = new Map<HTMLElement, string | null>();
    for (const { type, target, attributeName, oldValue, addedNodes, removedNodes } of records) {
      const el = target as HTMLElement;
      if (type === 'childList') {
        changed ||= [...addedNodes, ...removedNodes].some(
          (n) => n instanceof Element && !n.matches(LAYERS),
        );
      } else if (attributeName === 'style') {
        // A drag let go of the row: it glides from where it was held
        const held = dragOffset(oldValue);
        if (held && !el.style.transform) dropped.set(el, held);
      } else if (attributeName!.startsWith('aria-')) {
        if (!marks.has(el)) marks.set(el, oldValue);
      } else changed = true;
    }
    if (marks.size) this.mark(marks);
    if (changed || dropped.size) this.update(dropped);
  }

  private update(dropped: Map<HTMLElement, Offset>) {
    const before = this.places;
    const now = this.read();
    this.places = now;
    const { muted, areas } = this;
    this.muted = new Set();
    this.areas = [];
    if (!before?.size || this.dragging) return;

    const isQuiet = (el: Element) => muted.has(el) || areas.some((a) => a.contains(el));
    const full = this.full();
    const top = this.root.getBoundingClientRect().top;
    const seen = ({ host, y, h }: Place) =>
      host !== this.root || (top + y < window.innerHeight + 80 && top + y + h > -80);

    // ---- what is the same thing in another list ----
    const lost = new Map<string, HTMLElement>();
    for (const el of before.keys()) {
      if (el.dataset.flowId && !now.has(el)) lost.set(el.dataset.flowId, el);
    }
    const origin = new Map<HTMLElement, HTMLElement>();
    for (const el of now.keys()) {
      const twin = before.has(el) ? el : lost.get(el.dataset.flowId ?? '');
      if (twin) origin.set(el, twin);
    }
    const reborn = new Set(origin.values());

    /** How far the layout moved it, as the way back. */
    const shift = (el?: HTMLElement): Offset => {
      const from = el && before.get(origin.get(el) ?? el);
      const to = el && now.get(el);
      return from && to && from.host === to.host
        ? { x: from.x - to.x, y: from.y - to.y }
        : { x: 0, y: 0 };
    };
    const newInside = (frame?: HTMLElement): boolean =>
      !!frame && (!before.has(frame) || newInside(now.get(frame)!.frame));
    const goneInside = (frame?: HTMLElement): boolean =>
      !!frame && (!now.has(frame) || goneInside(before.get(frame)?.frame));
    const wasOpen = new Set([...before.values()].map((p) => p.host));

    // ---- first everything is measured, then it plays ----
    const plays: (() => void)[] = [];
    let i = 0;
    for (const [el, to] of now) {
      if (i >= MAX_MOVES) break;
      if (isQuiet(el)) continue;
      const twin = origin.get(el);
      if (!twin) {
        if (to.own || newInside(to.frame) || !seen(to) || !wasOpen.has(to.host)) continue;
        const n = i++;
        plays.push(() => this.grow(el, to, n, full));
        continue;
      }
      const from = before.get(twin)!;
      if (!seen(from) && !seen(to)) continue;
      if (el.matches(CARD) && (Math.abs(from.w - to.w) > 1 || Math.abs(from.h - to.h) > 1)) {
        plays.push(() => this.reshape(el, from, to, full));
      }
      if (to.own || el.dataset.flipId) continue; // moved by its own page (My day)
      const [a, b] = [shift(el), shift(to.frame)];
      const held = dropped.get(el) ?? (twin === el ? undefined : dragOffset(twin.style.cssText));
      const dx = a.x - b.x + (held?.x ?? 0);
      const dy = a.y - b.y + (held?.y ?? 0);
      if (Math.abs(dx) <= 1 && Math.abs(dy) <= 1) continue;
      const rest = this.travels.has(el) ? translateOf(el) : { x: 0, y: 0 };
      const n = held ? 0 : i++;
      plays.push(() => this.travel(el, dx + rest.x, dy + rest.y, n, full));
    }
    for (const [el, from] of before) {
      if (now.has(el) || reborn.has(el) || from.own || isQuiet(el) || !seen(from)) continue;
      if (goneInside(from.frame) || this.gone.size >= MAX_MOVES) continue;
      if (from.host !== this.root && !(from.host as HTMLDialogElement).open) continue;
      if (from.parent && !from.host.contains(from.parent)) continue;
      plays.push(() => this.leave(el, from));
    }
    plays.forEach((play) => play());
  }

  /** Keeps an animation until it ends; `after` runs then, or when it is stopped. */
  private keep(
    map: Map<HTMLElement, Animation>,
    el: HTMLElement,
    animation: Animation,
    after?: () => void,
  ) {
    map.set(el, animation);
    animation.onfinish = () => {
      if (map.get(el) !== animation) return;
      map.delete(el);
      after?.();
    };
  }

  private travel(el: HTMLElement, dx: number, dy: number, i: number, full: boolean) {
    this.travels.get(el)?.cancel();
    const animation = el.animate(
      { translate: [`${dx}px ${dy}px`, '0px 0px'] },
      {
        duration: CARD_MORPH_MS,
        delay: Math.min(i * 6, 90),
        easing: full ? SWING : CALM,
        fill: 'backwards',
      },
    );
    this.keep(this.travels, el, animation);
  }

  private grow(el: HTMLElement, { w, h }: Place, i: number, full: boolean) {
    const fold = el.dataset.flow === 'fold';
    const animation = el.animate(
      fold
        ? { clipPath: ['inset(0 0 100% 0)', 'inset(0 0 0% 0)'], opacity: [0, 1] }
        : { opacity: [0, 1], scale: [small(w, h), '1 1'] },
      {
        duration: CARD_MORPH_MS,
        delay: Math.min(i * 6, 90),
        easing: full && !fold ? SWING : CALM,
        fill: 'backwards',
      },
    );
    this.keep(this.grows, el, animation);
  }

  /** A card's box: the card itself is see-through meanwhile, `::before` stands in for it. */
  private reshape(card: HTMLElement, from: Box, to: Box, full: boolean) {
    if (card.dataset.roomMorph !== undefined || card.dataset.morphShell) return;
    let start = { w: from.w, h: from.h };
    if (this.shapes.has(card)) {
      const now = getComputedStyle(card, '::before');
      start = { w: parseFloat(now.width) || from.w, h: parseFloat(now.height) || from.h };
      this.shapes.get(card)!.cancel();
    } else {
      const { backgroundColor, borderColor, boxShadow } = getComputedStyle(card);
      card.style.setProperty('--flow-fill', backgroundColor);
      card.style.setProperty('--flow-line', borderColor);
      card.style.setProperty('--flow-shadow', boxShadow);
      card.dataset.flowShape = '';
    }
    // In step with the pieces that travel inside it
    const animation = card.animate(
      { width: [`${start.w}px`, `${to.w}px`], height: [`${start.h}px`, `${to.h}px`] },
      {
        duration: CARD_MORPH_MS,
        easing: full ? SWING : CALM,
        pseudoElement: '::before',
        fill: 'both',
      },
    );
    this.keep(this.shapes, card, animation, () => this.unshape(card, animation));
  }

  private unshape(card: HTMLElement, animation: Animation) {
    animation.cancel();
    delete card.dataset.flowShape;
    for (const name of ['--flow-fill', '--flow-line', '--flow-shadow']) {
      card.style.removeProperty(name);
    }
  }

  private leave(el: HTMLElement, { x, y, w, h, host, parent }: Place) {
    // In a list that scrolls by itself the copy goes into a window of the same size and scroll
    let area = parent;
    while (
      area &&
      area !== host &&
      area.scrollWidth <= area.clientWidth &&
      area.scrollHeight <= area.clientHeight &&
      !area.scrollTop
    ) {
      area = area.parentElement;
    }
    const scrolled = area && area !== host && /auto|scroll/.test(getComputedStyle(area).overflow);
    const pane = scrolled ? document.createElement('div') : undefined;
    if (pane && area) {
      const at = offsetIn(area, host);
      x -= at.x + area.clientLeft;
      y -= at.y + area.clientTop;
      if (y + h < area.scrollTop || y > area.scrollTop + area.clientHeight) return;
      Object.assign(pane.style, {
        position: 'absolute',
        overflow: 'hidden',
        pointerEvents: 'none',
        left: `${at.x + area.clientLeft}px`,
        top: `${at.y + area.clientTop}px`,
        width: `${area.clientWidth}px`,
        height: `${area.clientHeight}px`,
      });
    }
    let copy = el.cloneNode(true) as HTMLElement;
    if (el instanceof HTMLTableRowElement) {
      // A row alone loses its columns: take them from a row that stayed
      const cells = parent?.querySelector('tr')?.children;
      [...copy.children].forEach((cell, n) => {
        const like = cells?.[n];
        if (like instanceof HTMLElement && cell instanceof HTMLElement) {
          cell.style.width = `${like.offsetWidth}px`;
        }
      });
      const table = document.createElement('table');
      table.className = parent?.closest('table')?.className ?? '';
      table.style.tableLayout = 'fixed';
      table.append(copy);
      copy = table;
    }
    deaden(copy);
    for (const at of [copy, ...copy.querySelectorAll('[hidden]')]) at.removeAttribute('hidden');
    for (const name of ['data-morph', 'aria-label', 'data-flow-id']) copy.removeAttribute(name);
    Object.assign(copy.style, {
      position: 'absolute',
      pointerEvents: 'none',
      boxSizing: 'border-box',
      margin: '0',
      listStyle: 'none',
      transform: 'none',
      left: `${x}px`,
      top: `${y}px`,
      width: `${w}px`,
      height: `${h}px`,
    });
    const layer = pane ?? copy;
    layer.dataset.flowGone = '';
    if (pane) {
      deaden(pane);
      pane.append(copy);
    }
    host.append(layer);
    if (pane && area)
      pane.scrollTo?.({ left: area.scrollLeft, top: area.scrollTop, behavior: 'instant' });
    this.gone.add(layer);
    const fold = el.dataset.flow === 'fold';
    const animation = copy.animate(
      fold
        ? { clipPath: ['inset(0 0 0% 0)', 'inset(0 0 100% 0)'], opacity: [1, 0] }
        : { opacity: [1, 0], scale: ['1 1', small(w, h)] },
      { duration: 0.4 * CARD_MORPH_MS, easing: fold ? CALM : 'ease-in', fill: 'both' },
    );
    animation.onfinish = () => {
      layer.remove();
      this.gone.delete(layer);
    };
  }

  /** The mark of tabs and toggles: it flows from the old one, or grows in and shrinks away. */
  private mark(changes: Map<HTMLElement, string | null>) {
    const groups = new Map<Element, { on?: HTMLElement; off?: HTMLElement }>();
    for (const [el, was] of changes) {
      const now = el.getAttribute('aria-selected') ?? el.getAttribute('aria-pressed');
      if (now === was || !el.isConnected || el.closest('[data-flow-own], [inert]')) continue;
      const group = el.closest('[role="tablist"], [role="group"]') ?? el.parentElement!;
      const pair = groups.get(group) ?? {};
      pair[now === 'true' ? 'on' : 'off'] = el;
      groups.set(group, pair);
    }
    for (const [group, { on, off }] of groups) this.pill(group as HTMLElement, on, off);
  }

  private pill(group: HTMLElement, on?: HTMLElement, off?: HTMLElement) {
    const area = group.getBoundingClientRect();
    const boxOf = (el: Element): Box => {
      const r = el.getBoundingClientRect();
      return {
        x: r.left - area.left - group.clientLeft + group.scrollLeft,
        y: r.top - area.top - group.clientTop + group.scrollTop,
        w: r.width,
        h: r.height,
      };
    };
    const middle = (b: Box): Box => ({ x: b.x + b.w / 2, y: b.y + b.h / 2, w: 0, h: 0 });
    const last = this.pills.get(group);
    const start = last && boxOf(last.shape);
    last?.end();

    const el = (on ?? off)!;
    const box = boxOf(el);
    const from = start ?? (off ? boxOf(off) : middle(box));
    // The chosen one's final look, not the first frame of its colour transition. The one that is no
    // longer chosen still shows its old colour there
    if (on) on.style.transition = 'color 200ms 120ms';
    const { backgroundColor, borderRadius, boxShadow } = getComputedStyle(el);
    if (on) on.style.removeProperty('transition');
    if (/^(transparent|rgba\(0, 0, 0, 0\))$/.test(backgroundColor)) return;

    const shape = document.createElement('div');
    shape.dataset.flowPill = '';
    shape.setAttribute('aria-hidden', 'true');
    shape.className = 'pointer-events-none absolute top-0 left-0';
    Object.assign(shape.style, { backgroundColor, borderRadius, boxShadow });
    group.dataset.flowPills = '';
    if (on) on.dataset.flowMark = '';
    group.append(shape);
    const boxes = flowBoxes(from, on ? box : middle(box), {
      calm: this.full() && on ? false : 'early',
      steps: 24,
    });
    const animation = shape.animate(
      boxes.map((b) => ({
        transform: `translate(${b.x.toFixed(1)}px, ${b.y.toFixed(1)}px)`,
        width: `${b.w.toFixed(1)}px`,
        height: `${b.h.toFixed(1)}px`,
      })),
      { duration: PILL_MS, fill: 'both' },
    );
    const end = () => {
      animation.cancel();
      shape.remove();
      delete group.dataset.flowPills;
      if (on) {
        // Its own colours take over at once, not through their transition
        on.style.transition = 'none';
        delete on.dataset.flowMark;
        void on.offsetWidth;
        on.style.removeProperty('transition');
      }
      this.pills.delete(group);
    };
    animation.onfinish = end;
    this.pills.set(group, { shape, end });
  }

  /** Ends what runs inside `area` at once, in the final state. */
  private stop(area: Element) {
    for (const map of [this.travels, this.grows]) {
      for (const [el, animation] of map) {
        if (!area.contains(el) && el.isConnected) continue;
        animation.cancel();
        map.delete(el);
      }
    }
    for (const [card, animation] of this.shapes) {
      if (!area.contains(card) && card.isConnected) continue;
      this.shapes.delete(card);
      this.unshape(card, animation);
    }
    for (const [group, { end }] of this.pills) if (area.contains(group)) end();
    if (area !== this.root) return;
    this.gone.forEach((el) => el.remove());
    this.gone.clear();
  }

  destroy() {
    this.stop(this.root);
    this.watcher.disconnect();
    this.sizes?.disconnect();
    this.root.removeEventListener('pointerdown', this.onGrip, true);
    this.root.removeEventListener('dragstart', this.onDragStart, true);
    document.removeEventListener('drop', this.onDragEnd, true);
    document.removeEventListener('dragend', this.onDragEnd, true);
    running.delete(this);
  }
}

/** A tile starts from less than half its size, a wide row or a card from slightly less than its own. */
const small = (w: number, h: number) =>
  [w, h].map((side) => Math.max(0.4, 1 - 80 / (side || 1)).toFixed(2)).join(' ');
