/**
 * Draws a switch from one set of containers to another (#152). `takeShot` just before React replaces
 * the content, `playMorph` right after. The new content is real and clickable from the first moment;
 * what moves around it:
 *
 *   goo layer   under the page: plain shapes that flow, divide and merge (an SVG filter joins them)
 *   the page    its cards have no background while the shapes stand in for it; the content grows in
 *   old layer   over the page: a dead copy of the old content that shrinks away
 *
 * Only the empty shapes go through the filter, so text is never blurred.
 *
 * A container carries `data-morph="card"`; a control that moves as one piece (tabs, a filter)
 * `data-morph="bar"`; everything else on the page is loose content. Nested marks don't count.
 *
 * With `turn` (#158, `ui/PageTurn.tsx`) it is the same page for another day: the cards stay, lean aside and
 * back, and their content slides through them. `data-turn="still"` marks what the turn leaves alone.
 */
import { flowBoxes, flows, LEAN, MORPH_MS, TURN_MS, type Box, type Flow } from './morph';
import { prefersReducedMotion } from './motion';

export const canMorph = () =>
  typeof Element.prototype.animate === 'function' && !prefersReducedMotion();

type Kind = 'card' | 'bar' | 'loose' | 'still';

interface Piece {
  el: HTMLElement;
  kind: Kind;
  box: Box;
}

interface Shape {
  box: Box;
  color: string;
  radius: number;
}

interface OldPiece extends Piece {
  /** Its look when the picture was taken: below 1 when a move was cut short. */
  opacity: number;
  /** Where its slides are when a turn is cut short, in px from their place. */
  shifts: number[];
}

export interface Shot {
  shapes: Shape[];
  /** The dead copy, not in the document yet. */
  copy: HTMLElement;
  pieces: OldPiece[];
  /** Puts back what a copy loses (scroll positions); call once it is in the document. */
  restore: () => void;
  title?: { copy: HTMLElement; box: Box };
}

export interface MorphOptions {
  /** The positioned-while-moving parent of the scroll area; the layers go here. */
  stage: HTMLElement;
  /** The scroll area, a child of `stage`. */
  scroller: HTMLElement;
  /** The element whose content is switched, inside `scroller`. */
  root: HTMLElement;
  /** The page title's slot, outside the scroll area. */
  title?: HTMLElement | null;
  /** The same page turned to a later (1) or an earlier (-1) day instead of another page. */
  turn?: -1 | 1;
}

export interface Morph {
  running: () => boolean;
  /** The shapes as they are now, for the next move to start from. */
  shapes: () => Shape[];
  /** Ends at once in the final state. */
  finish: () => void;
}

/** More shapes than this and the rest just fade in. */
const MAX_SHAPES = 40;
/** How far past the visible area a tall card's shape reaches, so scrolling doesn't show its end. */
const MARGIN = 400;
/** The new page takes over from the shapes, which fade out under it. */
export const SETTLE_MS = 220;

/** Every move that runs: two of them can't draw the same cards. */
const live = new Set<{ root: HTMLElement; finish: () => void }>();
function finishOthers(root: HTMLElement, own?: Morph) {
  for (const { root: other, finish } of [...live]) {
    if (finish !== own?.finish && (root.contains(other) || other.contains(root))) finish();
  }
}

const SKIP = '.fixed, dialog, canvas, script';

/** The page's top-level pieces, by structure only: a copy gives the same list. */
function collect(root: HTMLElement): { el: HTMLElement; kind: Kind }[] {
  return [...root.children].flatMap((el) => {
    if (!(el instanceof HTMLElement) || el.matches(SKIP)) return [];
    const kind = el.dataset.morph as Kind | undefined;
    if (kind) return [{ el, kind }];
    return el.querySelector('[data-morph]') ? collect(el) : [{ el, kind: 'loose' as const }];
  });
}

const hasOwnText = (el: Element) =>
  [...el.childNodes].some((n) => n.nodeType === Node.TEXT_NODE && n.textContent!.trim());

/** The parts of a piece that shrink and grow, each around its own middle. By structure only. */
export function bits(el: HTMLElement): HTMLElement[] {
  if (hasOwnText(el)) return [el];
  const found = [...el.children].flatMap((child) => {
    const inner = [...child.children];
    const open =
      inner.length > 1 && inner.length <= 12 && !child.matches('table, button, a, select, label');
    return open && !hasOwnText(child) ? inner : [child];
  });
  const usable = found.filter((c): c is HTMLElement => c instanceof HTMLElement);
  return usable.length > 0 && usable.length <= 40 ? usable : [el];
}

/** What slides when a page turns: the content of a card, or a block that is in a card itself. */
const slidesOf = ({ el, kind }: { el: HTMLElement; kind: Kind }) =>
  kind === 'card' ? [...el.children].filter((c) => c instanceof HTMLElement) : [el];
const turned = (list: { el: HTMLElement; kind: Kind }[]) =>
  list.map((p) => (p.el.closest('[data-turn="still"]') ? { ...p, kind: 'still' as const } : p));

/** Where `el` is inside the stage. */
function boxOf(el: Element, stage: DOMRect): Box {
  const r = el.getBoundingClientRect();
  return { x: r.left - stage.left, y: r.top - stage.top, w: r.width, h: r.height };
}

const isVisible = (b: Box, stage: DOMRect) =>
  b.w > 4 && b.h > 4 && b.y < stage.height && b.y + b.h > 0 && b.x < stage.width && b.x + b.w > 0;

function shapeOf({ el, box }: { el: Element; box: Box }, stage: DOMRect): Shape {
  const y = Math.max(box.y, -MARGIN);
  const bottom = Math.min(box.y + box.h, stage.height + MARGIN);
  const style = getComputedStyle(el);
  return {
    box: { ...box, y, h: bottom - y },
    color: style.backgroundColor,
    radius: parseFloat(style.borderTopLeftRadius) || 0,
  };
}

/** The dead copy must not answer to ids, take part in forms or play its own animations again. */
export function deaden(copy: HTMLElement) {
  copy.setAttribute('aria-hidden', 'true');
  copy.setAttribute('inert', '');
  for (const el of [copy, ...copy.querySelectorAll('[id], [name], [autofocus]')]) {
    for (const name of ['id', 'name', 'autofocus']) el.removeAttribute(name);
  }
}

/** A picture of the old page. `last`: the move before, in case this one cuts it short. */
export function takeShot({ stage, scroller, root, title, turn }: MorphOptions, last?: Morph): Shot {
  finishOthers(root, last);
  const running = last?.running() ? last : undefined;
  const area = stage.getBoundingClientRect();
  const copy = root.cloneNode(true) as HTMLElement;
  const found = turn ? turned(collect(root)) : collect(root);
  const dead = collect(copy);
  const pieces: OldPiece[] = [];
  const shapes: Shape[] = [];

  const oldSelects = root.querySelectorAll('select');
  copy.querySelectorAll('select').forEach((s, i) => {
    s.selectedIndex = oldSelects[i]!.selectedIndex;
  });
  const scrollers = 'main, [class*="overflow-"]';
  const deadScrollers = copy.querySelectorAll(scrollers);
  const scrolled = [...root.querySelectorAll(scrollers)].flatMap((el, i) =>
    el.scrollLeft || el.scrollTop
      ? [{ el: deadScrollers[i]!, left: el.scrollLeft, top: el.scrollTop }]
      : [],
  );

  found.forEach(({ el, kind }, i) => {
    const box = boxOf(el, area);
    const twin = dead[i]!.el;
    if (kind === 'still') {
      twin.style.visibility = 'hidden';
      pieces.push({ el: twin, kind, box, opacity: 1, shifts: [] });
    } else if (isVisible(box, area)) {
      const opacity = running ? Number(getComputedStyle(el).opacity) : 1;
      const shifts =
        turn && running
          ? slidesOf({ el, kind }).map((s) => {
              // Fast clicks: never so far aside that the card stands empty
              const x = parseFloat(getComputedStyle(s).translate) || 0;
              return Math.max(-0.3 * box.w, Math.min(0.3 * box.w, x));
            })
          : [];
      pieces.push({ el: twin, kind, box, opacity, shifts });
      if (kind === 'card' && shapes.length < MAX_SHAPES) shapes.push(shapeOf({ el, box }, area));
    } else {
      // Out of sight: only its size matters, for the places of the others
      twin.replaceChildren();
      Object.assign(twin.style, {
        boxSizing: 'border-box',
        width: `${box.w}px`,
        height: `${box.h}px`,
      });
    }
  });
  copy.querySelectorAll(SKIP).forEach((el) => el.remove());

  const place = boxOf(root, area);
  Object.assign(copy.style, {
    width: `${place.w}px`,
    height: `${place.h}px`,
    maxWidth: 'none',
    margin: '0',
    // A tab's panel starts further down than the page itself
    marginTop: `${place.y + scroller.scrollTop}px`,
    marginLeft: `${place.x}px`,
  });

  const view = document.createElement('div');
  view.dataset.morphLayer = 'old';
  view.className = 'pointer-events-none absolute inset-0 z-1 overflow-hidden fade-top';
  view.toggleAttribute('data-scrolled', scroller.hasAttribute('data-scrolled'));
  view.append(copy);
  deaden(view);
  const { scrollTop } = scroller;

  const h1 = title?.querySelector('h1');
  let titleShot: Shot['title'];
  if (h1) {
    const heading = h1.cloneNode(true) as HTMLElement;
    deaden(heading);
    titleShot = { copy: heading, box: boxOf(h1, area) };
  }
  return {
    shapes: running ? running.shapes() : shapes,
    copy: view,
    pieces,
    restore: () => {
      view.scrollTop = scrollTop;
      for (const { el, left, top } of scrolled) el.scrollTo?.({ left, top, behavior: 'instant' });
    },
    title: titleShot,
  };
}

/** The filter that joins near shapes into one: blur, then keep what is dense enough. */
let filters = 0;
export function gooFilter() {
  const id = `morph-goo-${++filters}`;
  const holder = document.createElement('div');
  holder.className = 'absolute size-0';
  // Three cuts of the same blur: a wide coloured glow, a thin rim and the shapes themselves
  holder.innerHTML = `<svg width="0" height="0"><filter id="${id}" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB">
    <feGaussianBlur in="SourceGraphic" stdDeviation="1" result="blur"/>
    <feColorMatrix in="blur" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 18 -8.5" result="shape"/>
    <feColorMatrix in="blur" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 18 -7" result="wide"/>
    <feFlood data-flood="--primary-soft" result="glowColor"/>
    <feComposite in="glowColor" in2="blur" operator="in" result="glow"/>
    <feFlood data-flood="--border" result="rimColor"/>
    <feComposite in="rimColor" in2="wide" operator="in" result="rim"/>
    <feMerge><feMergeNode in="glow"/><feMergeNode in="rim"/><feMergeNode in="shape"/></feMerge>
  </filter></svg>`;
  for (const flood of holder.querySelectorAll<SVGElement>('[data-flood]')) {
    flood.style.setProperty('flood-color', `var(${flood.dataset.flood})`);
  }
  const blur = holder.querySelector('feGaussianBlur')!;
  return { id, holder, setBlur: (px: number) => blur.setAttribute('stdDeviation', px.toFixed(2)) };
}

/** Stickiness over time: none at both ends (crisp cards), most while the shapes part or meet. */
const REST_BLUR = 1;
const PEAK_BLUR = 12;
export const blurAt = (t: number) => {
  const k = t < 0.12 ? t / 0.12 : t < 0.5 ? 1 : Math.max(0, 1 - (t - 0.5) / 0.4);
  return REST_BLUR + (PEAK_BLUR - REST_BLUR) * k * k * (3 - 2 * k);
};

const middle = (b: Box) => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 });

/** A step from one box towards another, never a flight across the whole window. */
function step(from: Box, to: Box | undefined, share: number) {
  if (!to) return '0px 0px';
  const [a, b] = [middle(from), middle(to)];
  const near = (d: number) => Math.max(-260, Math.min(260, d * share)).toFixed(1);
  return `${near(b.x - a.x)}px ${near(b.y - a.y)}px`;
}

/** Plays the switch from `shot` to what is in `root` now. `full`: goo, dividing and springs. */
export function playMorph(
  shot: Shot,
  { stage, scroller, root, title, turn }: MorphOptions,
  { full }: { full: boolean },
): Morph {
  const running: Animation[] = [];
  const timers: ReturnType<typeof setTimeout>[] = [];
  const layers: HTMLElement[] = [];
  let frame = 0;
  let done = false;
  const ms = turn ? TURN_MS : MORPH_MS;
  if (turn) finishOthers(root); // tabs inside it that switched with the day

  // ---- measure, before anything is changed ----
  const area = stage.getBoundingClientRect();
  const startScroll = scroller.scrollTop;
  const pieces: Piece[] = (turn ? turned(collect(root)) : collect(root))
    .map((p) => ({ ...p, box: boxOf(p.el, area) }))
    .filter((p) => p.kind === 'still' || isVisible(p.box, area));
  const oldOf = (kind: Kind) => shot.pieces.filter((p) => p.kind === kind);
  const newOf = (kind: Kind) => pieces.filter((p) => p.kind === kind);
  // On a phone only the first card changes shape, and only into another card, not into a small tile
  const wide = (s?: { box: Box }) => !!s && s.box.w > area.width / 2;
  const limit = full || turn ? MAX_SHAPES : wide(shot.shapes[0]) && wide(newOf('card')[0]) ? 1 : 0;
  const oldShapes = shot.shapes.slice(0, limit);
  const shaped = newOf('card').slice(0, limit);
  const newShapes = shaped.map((p) => shapeOf(p, area));
  const moves = flows(
    oldShapes.map((s) => s.box),
    newShapes.map((s) => s.box),
  );

  const animate = (el: Element, frames: Keyframe[] | PropertyIndexedKeyframes, o: object) => {
    running.push(el.animate(frames, { duration: ms, fill: 'both', ...o }));
  };

  // ---- the shapes ----
  const goo = document.createElement('div');
  goo.dataset.morphLayer = 'goo';
  goo.setAttribute('aria-hidden', 'true');
  goo.className = 'pointer-events-none absolute inset-0 -z-1 overflow-hidden';
  const plane = document.createElement('div');
  plane.className = 'absolute inset-0';
  const field = document.createElement('div');
  field.className = 'absolute inset-0';
  field.append(plane);
  goo.append(field);
  const filter = full && moves.length ? gooFilter() : undefined;
  if (filter) {
    goo.append(filter.holder);
    field.style.filter = `url(#${filter.id})`;
  }
  /** A turned page: a card that keeps to one shape travels and unrolls with it, old and new. */
  const ride = (move: Flow, boxes: Box[]) => {
    const alone = (key: 'fromIndex' | 'toIndex') =>
      moves.filter((m) => !m.nucleus && m[key] === move[key]).length === 1;
    const old = alone('fromIndex') ? oldOf('card')[move.fromIndex ?? -1] : undefined;
    const now = alone('toIndex') ? shaped[move.toIndex ?? -1] : undefined;
    for (const [el, rest] of [
      [old?.el, move.from],
      [now?.el, move.to],
    ] as const) {
      if (!el) continue;
      animate(
        el,
        boxes.map((b) => ({
          translate: `${(b.x - rest.x).toFixed(1)}px ${(b.y - rest.y).toFixed(1)}px`,
          clipPath: `inset(0 ${(rest.w - b.w).toFixed(1)}px ${(rest.h - b.h).toFixed(1)}px 0)`,
        })),
        {},
      );
    }
  };
  /** To the side the old page leaves on; less when a turn cut short has it there already. */
  const lean = ({ from, to }: Flow) => {
    const there = Math.max(0, (to.x - from.x) * turn!);
    return -turn! * Math.max(0, LEAN - there);
  };
  const blobs = moves.map((move) => {
    const a = oldShapes[move.fromIndex ?? -1];
    const b = newShapes[move.toIndex ?? -1];
    const start = (a ?? b)!;
    const end = (b ?? a)!;
    const el = document.createElement('div');
    el.dataset.morphBlob = move.nucleus ?? '';
    el.className = shapeClass(full);
    const boxes = flowBoxes(move.from, move.to, {
      calm: !full,
      delay: move.nucleus === 'merge' ? 0.3 : 0,
      lean: full && turn ? lean(move) : 0,
    });
    animate(
      el,
      boxes.map((box) => ({
        transform: `translate(${box.x.toFixed(1)}px, ${box.y.toFixed(1)}px)`,
        width: `${box.w.toFixed(1)}px`,
        height: `${box.h.toFixed(1)}px`,
      })),
      {},
    );
    // The new colour is there before the new text
    animate(el, { backgroundColor: [start.color, end.color, end.color], offset: [0, 0.4, 1] }, {});
    animate(el, { borderRadius: [`${start.radius}px`, `${end.radius}px`] }, {});
    plane.append(el);
    if (turn && !move.nucleus) ride(move, boxes);
    return { el, color: end.color, radius: end.radius };
  });

  // ---- the new page grows in ----
  root.dataset.morphing = '';
  stage.dataset.morphStage = '';
  for (const { el } of shaped) el.dataset.morphShell = 'off';
  const IN = 0.28 * MORPH_MS;
  /** The kinds that change like another page does; a turned page slides instead. */
  const kinds = turn ? [] : (['card', 'bar', 'loose'] as const);
  for (const kind of kinds) {
    const before = oldOf(kind);
    const share = kind === 'bar' ? 1 : 0.4;
    newOf(kind).forEach((p, i) => {
      const source = kind === 'card' ? before[Math.min(i, before.length - 1)] : before[i];
      const further = !full && kind === 'card' && i > 0;
      const wait = IN + Math.min(i * 25, 0.15 * MORPH_MS);
      animate(
        p.el,
        { opacity: [0, 1] },
        { delay: wait, duration: 0.4 * MORPH_MS, easing: 'ease-out', fill: 'backwards' },
      );
      if (further) return;
      if (full && source) {
        animate(
          p.el,
          { translate: [step(p.box, source.box, share), '0px 0px'] },
          { easing: 'cubic-bezier(0.3, 1.25, 0.4, 1)', fill: 'backwards' },
        );
      }
      bits(p.el).forEach((bit, n) =>
        animate(
          bit,
          { scale: [full ? 0.4 : 0.8, 1] },
          {
            delay: wait + Math.min(n * 18, 0.12 * MORPH_MS),
            duration: 0.45 * MORPH_MS,
            easing: full ? 'cubic-bezier(0.3, 1.45, 0.5, 1)' : 'ease-out',
            fill: 'backwards',
          },
        ),
      );
    });
  }

  // ---- the old page shrinks away ----
  const OUT = turn ? ms : 0.42 * MORPH_MS;
  for (const kind of kinds) {
    const after = newOf(kind);
    oldOf(kind).forEach((p, i) => {
      const target = kind === 'card' ? after[Math.min(i, after.length - 1)] : after[i];
      if (kind === 'card' && i < oldShapes.length) p.el.dataset.morphShell = 'off';
      animate(p.el, { opacity: [p.opacity, 0] }, { duration: OUT, easing: 'ease-in' });
      if (!full && kind === 'card' && i > 0) return;
      if (full && target) {
        animate(
          p.el,
          { translate: ['0px 0px', step(p.box, target.box, kind === 'bar' ? 1 : 0.4)] },
          { duration: OUT, easing: 'ease-in' },
        );
      }
      bits(p.el).forEach((bit) =>
        animate(bit, { scale: [1, full ? 0.4 : 0.8] }, { duration: OUT, easing: 'ease-in' }),
      );
    });
  }

  // ---- or the page turns: old and new pass through the cards side by side ----
  const clips: HTMLElement[] = [];
  if (turn) {
    const slide = (el: HTMLElement, from: number, to: number, i: number) =>
      animate(
        el,
        { translate: [`${from}px 0px`, `${to}px 0px`] },
        {
          duration: 0.85 * ms,
          delay: Math.min(i * 35, 0.15 * ms),
          easing: full ? 'cubic-bezier(0.3, 1.08, 0.4, 1)' : 'cubic-bezier(0.22, 1, 0.36, 1)',
        },
      );
    for (const kind of ['card', 'bar', 'loose'] as const) {
      const [before, after] = [oldOf(kind), newOf(kind)];
      after.forEach((p, k) =>
        slidesOf(p).forEach((s, i) => slide(s, (before[k]?.shifts[i] ?? 0) + turn * p.box.w, 0, i)),
      );
      before.forEach((p) => {
        if (kind === 'card') p.el.dataset.morphShell = 'off';
        slidesOf(p).forEach((s, i) => slide(s, p.shifts[i] ?? 0, -turn * p.box.w, i));
      });
      for (const { el } of [...before, ...after]) {
        clips.push(kind === 'card' ? el : el.parentElement!);
      }
    }
    for (const el of clips) el.dataset.turnClip = '';
    // What is no page of its own only makes room
    newOf('still').forEach((p, i) => {
      const dy = (oldOf('still')[i]?.box.y ?? p.box.y) - p.box.y;
      if (Math.abs(dy) > 1) {
        animate(
          p.el,
          { translate: [`0px ${dy}px`, '0px 0px'] },
          { easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
        );
      }
    });
  }

  // ---- the title ----
  const h1 = title?.querySelector('h1');
  if (h1) {
    animate(
      h1,
      { opacity: [0, 1], scale: [0.5, 1] },
      {
        delay: IN,
        duration: 0.5 * MORPH_MS,
        easing: 'cubic-bezier(0.3, 1.45, 0.5, 1)',
        fill: 'backwards',
      },
    );
  }
  if (shot.title) {
    const { copy, box } = shot.title;
    copy.dataset.morphLayer = 'title';
    Object.assign(copy.style, {
      position: 'fixed',
      pointerEvents: 'none',
      left: `${box.x + area.left}px`,
      top: `${box.y + area.top}px`,
      width: `${Math.ceil(box.w + 1)}px`,
    });
    animate(copy, { opacity: [1, 0], scale: [1, 0.5] }, { duration: OUT, easing: 'ease-in' });
    document.body.append(copy);
    layers.push(copy);
  }

  stage.prepend(goo);
  stage.append(shot.copy);
  layers.push(goo, shot.copy);
  shot.restore();

  // The shapes belong to the page: they scroll with it
  const onScroll = () => {
    plane.style.transform = `translateY(${startScroll - scroller.scrollTop}px)`;
  };
  scroller.addEventListener('scroll', onScroll, { passive: true });

  if (filter) {
    const t0 = performance.now();
    const tick = (now: number) => {
      const t = Math.max(0, now - t0) / ms;
      filter.setBlur(turn ? (REST_BLUR + blurAt(t)) / 2 : blurAt(t)); // cards that stay: half as soft
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
  }

  const unclip = () => clips.forEach((el) => delete el.dataset.turnClip);
  const finish = () => {
    if (done) return;
    done = true;
    live.delete(entry);
    unclip();
    cancelAnimationFrame(frame);
    timers.forEach(clearTimeout);
    sizes?.disconnect();
    scroller.removeEventListener('scroll', onScroll);
    running.forEach((a) => a.cancel());
    layers.forEach((l) => l.remove());
    shaped.forEach(({ el }) => delete el.dataset.morphShell);
    delete root.dataset.morphing;
    // Another move may still run in the same place (a tab and its page)
    if (!stage.querySelector('[data-morph-layer="goo"]')) delete stage.dataset.morphStage;
  };

  const entry = { root, finish };
  live.add(entry);

  // The menu or the window changed the page's size: the shapes no longer fit
  const sizes =
    typeof ResizeObserver === 'function'
      ? new ResizeObserver(() => {
          const now = stage.getBoundingClientRect();
          if (Math.abs(now.width - area.width) > 1 || Math.abs(now.height - area.height) > 1) {
            finish();
          }
        })
      : undefined;
  sizes?.observe(stage);

  timers.push(
    setTimeout(() => shot.copy.remove(), OUT + 40),
    setTimeout(() => {
      unclip();
      for (const { el } of shaped) if (el.dataset.morphShell) el.dataset.morphShell = 'back';
      animate(goo, { opacity: [1, 0] }, { duration: SETTLE_MS, easing: 'ease-in' });
    }, ms),
    setTimeout(finish, ms + SETTLE_MS),
  );

  return {
    finish,
    running: () => !done,
    shapes: () => {
      const now = stage.getBoundingClientRect();
      return blobs
        .map(({ el, color, radius }) => ({ box: boxOf(el, now), color, radius }))
        .filter(({ box }) => box.w > 8 && box.h > 8);
    },
  };
}

/** With the filter a shape is bare (the rim is drawn around the joined ones); without it, a card. */
export const shapeClass = (bare: boolean) =>
  `absolute top-0 left-0 box-border ${bare ? '' : 'border border-border shadow-card'}`;
