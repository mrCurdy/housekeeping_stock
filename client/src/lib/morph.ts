/**
 * The geometry of containers that flow into other containers (#152): who becomes whom, and the way
 * there. No DOM here; `morphDom.ts` draws it.
 */

/** How long a page switch takes, on desktop and phone. The one number to tune. */
export const MORPH_MS = 900;

/** How long another day, month or room takes to turn in, like a page (#158). */
export const TURN_MS = 750;

/** How long a room card takes to grow out of its tile, or to return into it (#153). */
export const CARD_MORPH_MS = 650;

/** How long the menu takes to grow out of its button, or to return into it (#171). Below `MORPH_MS`. */
export const MENU_MORPH_MS = 600;

/** How long a dialog or a full-screen sheet takes to grow out of its trigger, or to return (#157). */
export const WINDOW_MORPH_MS = 550;

/** The same for small things: a dropdown menu, a toast, the cat. */
export const POPOVER_MORPH_MS = 420;

/** How long the mark of a pressed toggle or tab takes to flow to the chosen one (#156). */
export const PILL_MS = 500;

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Flow {
  from: Box;
  to: Box;
  /** The container it starts or ends as; none when it grows from or shrinks to a point. */
  fromIndex?: number;
  toIndex?: number;
  /** The body of a dividing or merged container; it only fills the gaps between the parts. */
  nucleus?: 'divide' | 'merge';
}

const point = (b: Box): Box => ({ x: b.x + b.w / 2, y: b.y + b.h / 2, w: 0, h: 0 });

/** Indexes in reading order: by row, then from the left. Tops within 24 px are one row. */
const readingOrder = (boxes: Box[]) =>
  boxes
    .map((b, i) => ({ i, row: Math.round(b.y / 24), x: b.x }))
    .sort((a, b) => a.row - b.row || a.x - b.x)
    .map(({ i }) => i);

/**
 * The parts of `parent` that will become `children`: the children's layout squeezed into it. Each
 * part reaches half-way over the gap to its neighbours, so together they still look like one.
 */
function parts(parent: Box, children: Box[]): Box[] {
  const left = Math.min(...children.map((c) => c.x));
  const top = Math.min(...children.map((c) => c.y));
  const kx = parent.w / (Math.max(...children.map((c) => c.x + c.w)) - left || 1);
  const ky = parent.h / (Math.max(...children.map((c) => c.y + c.h)) - top || 1);
  const GAP = 14;
  return children.map((c) => {
    const x = Math.max(parent.x, parent.x + (c.x - left - GAP) * kx);
    const y = Math.max(parent.y, parent.y + (c.y - top - GAP) * ky);
    const right = Math.min(parent.x + parent.w, parent.x + (c.x + c.w - left + GAP) * kx);
    const bottom = Math.min(parent.y + parent.h, parent.y + (c.y + c.h - top + GAP) * ky);
    return { x, y, w: right - x, h: bottom - y };
  });
}

/**
 * Pairs two sets of containers in reading order. The smaller side shares the bigger one out: a
 * container divides into its share, or a share merges into one. Everyone takes part.
 */
export function flows(from: Box[], to: Box[]): Flow[] {
  if (from.length > to.length) {
    return flows(to, from).map((f) => ({
      from: f.to,
      to: f.from,
      fromIndex: f.toIndex,
      toIndex: f.fromIndex,
      ...(f.nucleus && { nucleus: 'merge' as const }),
    }));
  }
  const targets = readingOrder(to);
  if (!from.length) return targets.map((i) => ({ from: point(to[i]!), to: to[i]!, toIndex: i }));
  return readingOrder(from).flatMap((fromIndex, k): Flow[] => {
    const parent = from[fromIndex]!;
    const share = targets.filter((_, j) => Math.floor((j * from.length) / to.length) === k);
    if (share.length === 1) {
      return [{ from: parent, to: to[share[0]!]!, fromIndex, toIndex: share[0] }];
    }
    const starts = parts(
      parent,
      share.map((i) => to[i]!),
    );
    return [
      { from: parent, to: point(parent), fromIndex, nucleus: 'divide' },
      ...share.map((i, n) => ({ from: starts[n]!, to: to[i]!, fromIndex, toIndex: i })),
    ];
  });
}

const clamp = (t: number) => Math.min(1, Math.max(0, t));

/** A soft spring from 0 to 1 that starts at rest and swings about 6 % past the end. */
export function spring(t: number): number {
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  return 1 - Math.exp(-5 * t) * (Math.cos(5.5 * t) + (5 / 5.5) * Math.sin(5.5 * t));
}

const easeOut = (t: number) => 1 - (1 - t) ** 3;
const easeInOut = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2);

/** How much later the trailing edges set off (share of the whole time). */
const LAG = 0.14;

/** How far a card leans to the side its old page leaves on, in px. */
export const LEAN = 16;
/** Out, back past the middle, and to rest: 0 at both ends. */
const jelly = (t: number) => 1.9 * Math.exp(-3.4 * t) * Math.sin(2 * Math.PI * t) * (1 - t);

/**
 * The boxes on the way from one container to another, evenly spaced in time. Every edge has its own
 * spring: the ones that move outwards go first, so the shape stretches, then pulls itself together.
 * `calm`: all edges together and no swing (`'early'`: most of the way at once, before the content). `delay`: the share of the time to wait first.
 * `lean`: every box is pulled this many px sideways on the way, the edge in front first (a turned page).
 */
export function flowBoxes(
  from: Box,
  to: Box,
  {
    calm = false,
    delay = 0,
    steps = 40,
    lean = 0,
  }: { calm?: boolean | 'early'; delay?: number; steps?: number; lean?: number } = {},
): Box[] {
  const edge = (a: number, b: number, outwards: boolean) => (t: number) => {
    if (calm) return a + (b - a) * (calm === 'early' ? easeOut : easeInOut)(t);
    return a + (b - a) * spring(outwards ? t / (1 - LAG) : (t - LAG) / (1 - LAG));
  };
  const left = edge(from.x, to.x, to.x < from.x);
  const top = edge(from.y, to.y, to.y < from.y);
  const right = edge(from.x + from.w, to.x + to.w, to.x + to.w > from.x + from.w);
  const bottom = edge(from.y + from.h, to.y + to.h, to.y + to.h > from.y + from.h);
  return Array.from({ length: steps + 1 }, (_, i) => {
    if (i === 0) return from;
    if (i === steps) return to;
    const t = clamp((i / steps - delay) / (1 - delay));
    const pull = (first: boolean) => (lean ? lean * jelly(first ? t : clamp(t - LAG)) : 0);
    const x = left(t) + pull(lean < 0);
    const y = top(t);
    return { x, y, w: Math.max(0, right(t) + pull(lean > 0) - x), h: Math.max(0, bottom(t) - y) };
  });
}
