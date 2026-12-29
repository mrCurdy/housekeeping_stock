/**
 * Tiles and cards travel to their new places instead of jumping there (#170): after a sort, a filter,
 * an opened card or a resize. The ones that come grow in, the ones that go shrink away as dead copies.
 * Positions are the layout's own (`offsetLeft`/`offsetTop` inside `root`, which must be positioned), so
 * a move that is still running or a scrolled page doesn't disturb the next one.
 */
import { CARD_MORPH_MS } from './morph';
import { canMorph, deaden } from './morphDom';

interface Place {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface ReflowOptions {
  /** On a phone: no swing. */
  full: boolean;
  /** Pieces the open card itself grows out of or returns into: they neither come nor go. */
  skip?: (el: HTMLElement) => boolean;
  /** Everything starts over from where it is, so the final places can be measured in between. */
  restart?: boolean;
}

function placeOf(el: HTMLElement, root: HTMLElement): Place {
  const place = { x: 0, y: 0, w: el.offsetWidth, h: el.offsetHeight };
  for (
    let at: Element | null = el;
    at instanceof HTMLElement && at !== root;
    at = at.offsetParent
  ) {
    place.x += at.offsetLeft;
    place.y += at.offsetTop;
  }
  return place;
}

/** How far a running move still has to go. */
function pending(el: HTMLElement) {
  const [x = 0, y = 0] = getComputedStyle(el)
    .translate.split(' ')
    .map((v) => parseFloat(v) || 0);
  return { x, y };
}

export class Reflow {
  private places?: Map<HTMLElement, Place>;
  private moves = new Map<HTMLElement, Animation>();
  private leaving = new Set<HTMLElement>();

  constructor(
    private root: HTMLElement,
    private selector: string,
  ) {}

  private read() {
    const found = [...this.root.querySelectorAll<HTMLElement>(this.selector)];
    return new Map(
      found
        .filter((el) => !el.closest('[inert]'))
        .map((el) => [el, placeOf(el, this.root)] as const),
    );
  }

  /** Call after every change. Returns what plays the moves; nothing on the first call. */
  update({ full, skip, restart }: ReflowOptions): () => void {
    const before = this.places;
    const now = this.read();
    this.places = now;
    if (!before?.size || !canMorph()) return () => {};

    const travel: { el: HTMLElement; dx: number; dy: number }[] = [];
    const come: HTMLElement[] = [];
    for (const [el, to] of now) {
      const from = before.get(el);
      if (!from) {
        if (!skip?.(el)) come.push(el);
        continue;
      }
      const running = this.moves.has(el);
      const moved = Math.abs(from.x - to.x) > 1 || Math.abs(from.y - to.y) > 1;
      if (!moved && !(restart && running)) continue;
      const rest = running ? pending(el) : { x: 0, y: 0 };
      this.moves.get(el)?.cancel();
      this.moves.delete(el);
      travel.push({ el, dx: from.x - to.x + rest.x, dy: from.y - to.y + rest.y });
    }
    const go = [...before].filter(([el]) => !now.has(el) && !skip?.(el));

    return () => {
      const swing = full ? 'cubic-bezier(0.3, 1.25, 0.4, 1)' : 'cubic-bezier(0.22, 1, 0.36, 1)';
      travel.forEach(({ el, dx, dy }, i) =>
        this.move(el, { translate: [`${dx}px ${dy}px`, '0px 0px'] }, i, swing),
      );
      come.forEach((el, i) => this.move(el, { opacity: [0, 1], scale: [0.4, 1] }, i, swing));
      for (const [el, place] of go) this.leave(el, place);
    };
  }

  private move(el: HTMLElement, frames: PropertyIndexedKeyframes, i: number, easing: string) {
    const animation = el.animate(frames, {
      duration: CARD_MORPH_MS,
      delay: Math.min(i * 6, 90),
      easing,
      fill: 'backwards',
    });
    this.moves.set(el, animation);
    animation.onfinish = () => {
      if (this.moves.get(el) === animation) this.moves.delete(el);
    };
  }

  private leave(el: HTMLElement, { x, y, w, h }: Place) {
    const copy = el.cloneNode(true) as HTMLElement;
    deaden(copy);
    for (const name of ['data-morph', 'data-room-door', 'aria-label']) copy.removeAttribute(name);
    copy.dataset.reflowGone = '';
    Object.assign(copy.style, {
      position: 'absolute',
      pointerEvents: 'none',
      left: `${x}px`,
      top: `${y}px`,
      width: `${w}px`,
      height: `${h}px`,
    });
    this.root.append(copy);
    this.leaving.add(copy);
    const animation = copy.animate(
      { opacity: [1, 0], scale: [1, 0.4] },
      { duration: 0.4 * CARD_MORPH_MS, easing: 'ease-in', fill: 'both' },
    );
    animation.onfinish = () => {
      copy.remove();
      this.leaving.delete(copy);
    };
  }

  /** Ends everything at once. */
  stop() {
    this.moves.forEach((a) => a.cancel());
    this.moves.clear();
    this.leaving.forEach((el) => el.remove());
    this.leaving.clear();
  }
}
