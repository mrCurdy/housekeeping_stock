import { describe, expect, it } from 'vitest';
import { advance, createEngine, LIVES, press, tickMs, type Engine } from '../engine';
import { letter } from '../letters';
import { HEIGHT, WIDTH, type Matrix } from '../matrix';
import { createRng } from '../rng';
import { DEMO_TOP } from '../screen';
import { defaultSaved } from '../storage';
import { frogger, HOMES, START, TIME, type FroggerState, type Lane } from './frogger';
import { GAMES } from '.';

const init = (level = 1, seed = 1) =>
  frogger.init({ speed: 1, level, variant: 0 }, createRng(seed));
const status = (state: FroggerState) => frogger.result(state).status;
const rowsOf = (matrix: Matrix) => matrix.map((r) => r.map((c) => (c ? '#' : '.')).join(''));

const ROAD = 12;
const RIVER = 5;
/** A lane that moves every tick; `pattern` repeats along the row, `#` = car or log. */
const lane = (pattern: string, dir: 1 | -1 = 1, every = 1): Lane => ({
  pattern,
  dir,
  every,
  shift: 0,
});
/** The frog at (x, y), with these lanes in place of the own ones. */
const at = (x: number, y: number, lanes: Record<number, Lane> = {}): FroggerState => {
  const state = init();
  return { ...state, frog: { x, y }, lanes: state.lanes.map((l, row) => lanes[row] ?? l) };
};

const playing = (): Engine => {
  let engine = createEngine([frogger as never], defaultSaved(), 5);
  engine = press({ ...engine, reduced: true }, 'power');
  return press(engine, 'start');
};
const stateOf = (engine: Engine) => engine.run!.state as FroggerState;
const withState = (engine: Engine, state: FroggerState): Engine => ({
  ...engine,
  run: { ...engine.run!, state },
});

describe('frogger', () => {
  it('is in the menu as D, between Race and Snake', () => {
    expect(GAMES[3]).toBe(frogger);
    expect(frogger.id).toBe('D');
    expect(frogger.variants).toBe(1);
    expect(letter('D').cells.length).toBeGreaterThan(0);
  });

  it('starts at the bottom with a road, a river and empty homes', () => {
    const state = init();
    expect(state.frog).toEqual({ x: 4, y: START });
    expect(state.homes).toEqual(HOMES.map(() => false));
    expect(state.time).toBe(TIME);
    const rows = rowsOf(frogger.view(state).matrix);
    // the bank with its open homes, and the full timer
    expect(rows[1]).toBe('#.#.##.#.#');
    expect(rows[HEIGHT - 1]).toBe('#'.repeat(WIDTH));
    expect(rows[START]).toBe('....#.....');
  });

  it('moves a cell per arrow, once per press, and not off the field', () => {
    expect(frogger.once).toEqual(['left', 'right', 'up', 'down']);
    const state = at(4, START);
    expect(frogger.input(state, 'left').frog).toEqual({ x: 3, y: START });
    expect(frogger.input(state, 'right').frog).toEqual({ x: 5, y: START });
    expect(frogger.input(at(4, 9), 'down').frog).toEqual({ x: 4, y: 10 });
    expect(frogger.input(state, 'down')).toBe(state);
    expect(frogger.input(state, 'rotate')).toBe(state);
    const edge = at(0, START);
    expect(frogger.input(edge, 'left')).toBe(edge);
  });

  it('is knocked out by a car, coming or walked into', () => {
    const coming = at(4, ROAD, { [ROAD]: lane('...#......') });
    const hit = frogger.step(coming);
    expect(status(hit)).toBe('lost');
    expect(frogger.sound?.(coming, hit)).toBe('crash');
    expect(frogger.step(hit)).toBe(hit);
    expect(frogger.input(hit, 'up')).toBe(hit);

    const below = at(4, ROAD + 1, { [ROAD]: lane('....#.....') });
    expect(status(frogger.input(below, 'up'))).toBe('lost');
  });

  it('moves the lanes at their own pace', () => {
    const state = at(4, START, { [ROAD]: lane('#.........', 1, 2) });
    const first = frogger.step(state);
    expect(first.lanes[ROAD]!.shift).toBe(0);
    const second = frogger.step(first);
    expect(second.lanes[ROAD]!.shift).toBe(1);
    expect(rowsOf(frogger.view(second).matrix)[ROAD]).toBe('.#........');
  });

  it('is carried by a log', () => {
    const state = at(4, RIVER, { [RIVER]: lane('...###....') });
    const right = frogger.step(state);
    expect(right.frog).toEqual({ x: 5, y: RIVER });
    expect(status(right)).toBe('running');
    const left = frogger.step(at(4, RIVER, { [RIVER]: lane('...###....', -1) }));
    expect(left.frog).toEqual({ x: 3, y: RIVER });
    expect(status(left)).toBe('running');
    // on the log the frog is the dark cell
    expect(rowsOf(frogger.view(state).matrix)[RIVER]).toBe('...#.#....');
  });

  it('drowns beside a log, and is lost when carried off the field', () => {
    const below = at(8, RIVER + 1, { [RIVER]: lane('..###.....') });
    const jumped = frogger.input({ ...below, frog: { x: 8, y: RIVER + 1 } }, 'up');
    expect(status(jumped)).toBe('lost');
    const off = frogger.step(at(9, RIVER, { [RIVER]: lane('#########.') }));
    expect(status(off)).toBe('lost');
  });

  it('fills a home, scores and sends the next frog', () => {
    const state = { ...at(HOMES[1]!, 2), time: 7 };
    const home = frogger.input(state, 'up');
    expect(home.homes).toEqual([false, true, false, false]);
    expect(home.frog).toEqual({ x: 4, y: START });
    expect(home.time).toBe(TIME);
    expect(frogger.result(home)).toEqual({ score: 100, status: 'running' });
    expect(frogger.sound?.(state, home)).toBe('eat');
    expect(rowsOf(frogger.view(home).matrix)[1]![HOMES[1]!]).toBe('#');
  });

  it('is lost against the bank or in a taken home', () => {
    expect(status(frogger.input(at(4, 2), 'up'))).toBe('lost');
    const taken = { ...at(HOMES[0]!, 2), homes: [true, false, false, false] };
    expect(status(frogger.input(taken, 'up'))).toBe('lost');
  });

  it('passes the stage with every home filled', () => {
    const last = { ...at(HOMES[3]!, 2), homes: [true, true, true, false] };
    const after = frogger.input(last, 'up');
    expect(status(after)).toBe('cleared');
    expect(frogger.result(after).score).toBe(HOMES.length * 100);
    expect(frogger.sound?.(last, after)).toBe('line');

    const engine = press(withState(playing(), last), 'up');
    expect(engine.run!.speed).toBe(2);
    expect(engine.run!.lives).toBe(LIVES);
    expect(engine.run!.banked).toBe(HOMES.length * 100);
    expect(stateOf(engine).homes).toEqual(HOMES.map(() => false));
  });

  it('runs out of time', () => {
    let state = at(4, START);
    for (let i = 0; i < TIME / 2; i++) state = frogger.step(state);
    expect(rowsOf(frogger.view(state).matrix)[HEIGHT - 1]).toBe('#####.....');
    for (let i = 0; i < TIME / 2 - 1; i++) state = frogger.step(state);
    expect(status(state)).toBe('running');
    const late = frogger.step(state);
    expect(status(late)).toBe('lost');
    expect(frogger.sound?.(state, late)).toBe('crash');
  });

  it('costs a life each time, and the game ends with the last', () => {
    const doomed = { ...at(4, START), time: 1 };
    let engine = playing();
    for (let lives = LIVES - 1; lives > 0; lives--) {
      engine = advance(withState(engine, doomed), tickMs(1));
      expect(engine.run!.lives).toBe(lives);
      expect(stateOf(engine).time).toBe(TIME);
    }
    engine = advance(withState(engine, doomed), tickMs(1));
    expect(engine.mode).toBe('over');
  });

  it('has safe strips and a car or log in every other lane at every level', () => {
    for (let level = 1; level <= 15; level++) {
      const { lanes } = init(level, level);
      lanes.forEach((l, row) => {
        const moving = (row >= 2 && row <= 8) || (row >= 10 && row <= 17);
        expect(l !== null).toBe(moving);
        if (l) expect(l.pattern).toMatch(/^(?=.*#)(?=.*\.)/);
      });
    }
  });

  it('has a moving demo in the lower part', () => {
    const frames = Array.from({ length: 40 }, (_, i) => frogger.demo(i));
    expect(new Set(frames.map((f) => rowsOf(f).join())).size).toBeGreaterThan(5);
    for (const frame of frames) {
      expect(frame.slice(0, DEMO_TOP).some((r) => r.some(Boolean))).toBe(false);
      expect(frame.slice(DEMO_TOP).some((r) => r.some(Boolean))).toBe(true);
    }
  });
});
