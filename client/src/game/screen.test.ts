import { describe, expect, it } from 'vitest';
import {
  advance,
  ANIMATION_FRAMES,
  ANIMATION_MS,
  createEngine,
  DEMO_MS,
  press,
  type Engine,
  type Game,
} from './engine';
import { createMatrix, HEIGHT, sprite, stamp, WIDTH } from './matrix';
import { curtain, DEMO_TOP, screenOf } from './screen';
import { defaultSaved, loadSaved, storeSaved, type Saved } from './storage';

/** The demo walks a dot along the bottom row; `right` ends the game. */
const game = (id: string, variants = 1): Game<{ over: boolean; variant: number }> => ({
  id,
  variants,
  init: ({ variant }) => ({ over: false, variant }),
  input: (s, b) => ({ ...s, over: b === 'right' }),
  step: (s) => s,
  view: () => ({ matrix: stamp(createMatrix(), sprite(['#']), 0, 0) }),
  result: (s) => ({ score: 5, status: s.over ? 'over' : 'running' }),
  demo: (frame) => stamp(createMatrix(), sprite(['#']), frame % WIDTH, HEIGHT - 1),
});
const games = [game('A'), game('B', 3)];

const start = (saved: Saved = defaultSaved(), reduced = false): Engine => ({
  ...createEngine(games, saved, 1),
  reduced,
});
const animate = (e: Engine, frames = ANIMATION_FRAMES) => {
  for (let i = 0; i < frames; i++) e = advance(e, ANIMATION_MS);
  return e;
};
const inMenu = (e = start()) => animate(press(e, 'power'));
const lit = (e: Engine) => screenOf(e).matrix.flat().filter(Boolean).length;
const rows = (e: Engine, from: number, to: number) => screenOf(e).matrix.slice(from, to);

describe('curtain', () => {
  const under = createMatrix();

  it('fills from the bottom up, then clears from the top down', () => {
    const full = (frame: number) => curtain(under, frame).map((row) => row.every(Boolean));
    expect(full(0).lastIndexOf(false)).toBe(HEIGHT - 2);
    expect(full(0)[HEIGHT - 1]).toBe(true);
    expect(full(HEIGHT - 1).every(Boolean)).toBe(true);
    expect(full(HEIGHT)[0]).toBe(false);
    expect(full(HEIGHT)[1]).toBe(true);
    expect(
      curtain(under, ANIMATION_FRAMES - 1)
        .flat()
        .some(Boolean),
    ).toBe(false);
  });

  it('turns every cell on once and off once: nothing flashes', () => {
    for (let y = 0; y < HEIGHT; y++) {
      let changes = 0;
      for (let f = 1; f < ANIMATION_FRAMES; f++) {
        if (curtain(under, f)[y]![0] !== curtain(under, f - 1)[y]![0]) changes++;
      }
      expect(changes).toBeLessThanOrEqual(2);
    }
  });
});

describe('screenOf', () => {
  it('is blank when off and fills during the splash', () => {
    expect(lit(start())).toBe(0);
    const boot = press(start(), 'power');
    expect(lit(animate(boot, HEIGHT - 1))).toBe(WIDTH * HEIGHT);
  });

  it('shows the letter over a looping demo', () => {
    const e = inMenu();
    expect(rows(e, 0, DEMO_TOP).flat().some(Boolean)).toBe(true);
    expect(screenOf(e).matrix[HEIGHT - 1]![0]).toBe(true);
    const later = advance(e, DEMO_MS);
    expect(screenOf(later).matrix[HEIGHT - 1]![1]).toBe(true);
    expect(rows(later, 0, DEMO_TOP)).toEqual(rows(e, 0, DEMO_TOP));
    expect(rows(press(e, 'right'), 0, DEMO_TOP)).not.toEqual(rows(e, 0, DEMO_TOP));
  });

  it('is blank in a menu with no games, and Start does nothing', () => {
    const e = animate(press(createEngine([], defaultSaved(), 1), 'power'));
    expect(lit(e)).toBe(0);
    expect(press(e, 'start').mode).toBe('menu');
  });

  it('draws the curtain over the finished game, then returns to the menu with the record', () => {
    const over = press(press(inMenu(), 'start'), 'right');
    expect(over.mode).toBe('over');
    expect(screenOf(over).matrix[0]![0]).toBe(true); // still the game's last view
    expect(lit(animate(over, HEIGHT - 1))).toBe(WIDTH * HEIGHT);
    const done = animate(over);
    expect(done.mode).toBe('menu');
    expect(done.saved.records).toEqual({ A: 5 });
  });
});

describe('reduced motion', () => {
  it('has no splash, a still demo and no curtain', () => {
    const menu = press(start(defaultSaved(), true), 'power');
    expect(menu.mode).toBe('menu');
    expect(advance(menu, DEMO_MS)).toEqual(menu);
    expect(screenOf({ ...menu, frame: 3 })).toEqual(screenOf(menu));

    const over = press(press(menu, 'start'), 'right');
    const later = animate(over, HEIGHT - 1);
    expect(later.mode).toBe('over');
    expect(screenOf(later)).toEqual(screenOf(over));
    expect(lit(later)).toBe(1);
    expect(animate(over).mode).toBe('menu');
  });
});

describe('the menu choice', () => {
  it('is kept: the game, and each game its variant', () => {
    let e = press(inMenu(), 'right');
    e = press(e, 'rotate');
    e = press(e, 'rotate');
    expect(e.saved).toMatchObject({ game: 'B', variants: { B: 2 } });
    const left = press(e, 'left');
    expect(left).toMatchObject({ game: 0, variant: 0 });
    expect(press(left, 'right').variant).toBe(2);

    const values = new Map<string, string>();
    const store = {
      getItem: (k: string) => values.get(k) ?? null,
      setItem: (k: string, v: string) => void values.set(k, v),
    };
    storeSaved(e.saved, store);
    const next = start(loadSaved(store));
    expect(next).toMatchObject({ game: 1, variant: 2 });
    expect(press(inMenu(next), 'start').run!.state).toMatchObject({ variant: 2 });
  });

  it('falls back when the saved game or variant is gone', () => {
    const e = start({ ...defaultSaved(), game: 'Z', variants: { A: 7 } });
    expect(e).toMatchObject({ game: 0, variant: 0 });
  });
});
