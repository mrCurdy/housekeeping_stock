import { describe, expect, it } from 'vitest';
import { advance, createEngine, LIVES, press, tickMs, type Engine } from '../engine';
import { letter } from '../letters';
import { HEIGHT, WIDTH, type Matrix } from '../matrix';
import { createRng } from '../rng';
import { DEMO_TOP } from '../screen';
import { defaultSaved } from '../storage';
import { catchBall, type Ball } from './ball';
import { breakout, type BreakoutState } from './breakout';
import { GAMES } from '.';

const init = (level = 1, seed = 1) =>
  breakout.init({ speed: 1, level, variant: 0 }, createRng(seed));
const text = (row: readonly boolean[] | undefined) =>
  (row ?? []).map((c) => (c ? '#' : '.')).join('');
const bricks = ({ bricks }: BreakoutState) => bricks.flat().filter(Boolean).length;
/** A state with only the given bricks. */
const only = (list: [number, number][], patch: Partial<BreakoutState> = {}): BreakoutState => {
  const state = init();
  const field = state.bricks.map((row, y) =>
    row.map((_, x) => list.some(([bx, by]) => bx === x && by === y)),
  );
  return { ...state, bricks: field, paddle: 3, ...patch };
};
const ball = (patch: Partial<Ball>): Ball => ({
  x: 4,
  y: 10,
  dx: 1,
  dy: -1,
  every: 1,
  phase: 0,
  ...patch,
});

/** A player who never misses, returning the ball with any part of the paddle that reaches it. */
const autoplay = (from: BreakoutState, ticks: number, seed: number): BreakoutState => {
  let state = from;
  const rng = createRng(seed);
  for (let i = 0; i < ticks && breakout.result(state).status === 'running'; i++) {
    if (!state.ball) state = breakout.input(state, 'rotate');
    const reach = [0, 1, 2, 3, 4, 5, 6].filter((at) => catchBall(state.ball!, at));
    state = breakout.step({ ...state, paddle: reach[rng.int(reach.length)]! });
  }
  return state;
};

describe('breakout', () => {
  it('is in the menu with its letter', () => {
    expect(GAMES[6]).toBe(breakout);
    expect(breakout.id).toBe('H');
    expect(letter('H').cells.length).toBeGreaterThan(0);
  });

  it('starts with a wall, higher at a higher level, and the ball on the paddle', () => {
    expect(bricks(init(1))).toBe(3 * WIDTH);
    expect(bricks(init(15))).toBe(7 * WIDTH);
    const state = init();
    expect(state.ball).toBeNull();
    const { matrix } = breakout.view(state);
    expect(text(matrix[HEIGHT - 1])).toBe('...####...');
    expect(text(matrix[HEIGHT - 2]).replace(/\./g, '')).toBe('#');
    expect(breakout.step(state)).toBe(state);
  });

  it('moves the paddle up to the walls, the waiting ball with it', () => {
    let state = init();
    for (let i = 0; i < WIDTH; i++) state = breakout.input(state, 'left');
    expect(state.paddle).toBe(0);
    expect(breakout.input(state, 'left')).toBe(state);
    expect(text(breakout.view(state).matrix[HEIGHT - 2])).toMatch(/^\.\.?#\.+$/);
  });

  it('launches the ball with Rotate, once', () => {
    const state = init();
    const launched = breakout.input(state, 'rotate');
    expect(launched.ball).toMatchObject({ y: HEIGHT - 2, dy: -1 });
    expect(breakout.sound?.(state, launched)).toBe('fire');
    expect(breakout.input(launched, 'rotate')).toBe(launched);
    expect(breakout.step(launched).ball!.y).toBe(HEIGHT - 3);
  });

  it('breaks the brick it hits and scores', () => {
    const before = only(
      [
        [4, 9],
        [0, 2],
      ],
      { ball: ball({}) },
    );
    const after = breakout.step(before);
    expect(bricks(after)).toBe(1);
    expect(after.ball).toMatchObject({ dy: 1 });
    expect(breakout.result(after)).toEqual({ score: 10, status: 'running' });
    expect(breakout.sound?.(before, after)).toBe('eat');
  });

  it('passes the stage when the last brick goes', () => {
    const before = only([[4, 9]], { ball: ball({}), broken: 29 });
    const after = breakout.step(before);
    expect(breakout.result(after).status).toBe('cleared');
    expect(breakout.sound?.(before, after)).toBe('line');
  });

  it('returns the ball from the paddle', () => {
    const before = only([[0, 2]], { ball: ball({ y: HEIGHT - 2, dy: 1 }) });
    const after = breakout.step(before);
    expect(after.ball).toMatchObject({ x: 4, y: HEIGHT - 3, dy: -1, dx: -1 });
    expect(breakout.sound?.(before, after)).toBe('fire');
  });

  it('loses a life with a missed ball', () => {
    const before = only([[0, 2]], { paddle: 0, ball: ball({ x: 7, y: HEIGHT - 2, dy: 1 }) });
    const after = breakout.step(before);
    expect(breakout.result(after).status).toBe('lost');
    expect(breakout.sound?.(before, after)).toBe('crash');
    expect(breakout.step(after)).toBe(after);
    expect(breakout.input(after, 'left')).toBe(after);

    let engine: Engine = createEngine([breakout as never], defaultSaved(), 5);
    engine = press(press({ ...engine, reduced: true }, 'power'), 'start');
    engine = advance({ ...engine, run: { ...engine.run!, state: before } }, tickMs(1));
    expect(engine.run!.lives).toBe(LIVES - 1);
    expect((engine.run!.state as BreakoutState).ball).toBeNull();
  });

  it('never gets stuck: a player who returns the ball clears every wall', () => {
    for (let level = 1; level <= 15; level += 3) {
      for (const seed of [2, 9]) {
        const end = autoplay(init(level), 20000, seed);
        expect(breakout.result(end).status).toBe('cleared');
      }
    }
  });

  it('has a moving demo in the lower part', () => {
    const frames: Matrix[] = Array.from({ length: 40 }, (_, i) => breakout.demo(i));
    expect(new Set(frames.map((f) => JSON.stringify(f))).size).toBeGreaterThan(10);
    for (const frame of frames) {
      expect(frame.slice(0, DEMO_TOP).some((r) => r.some(Boolean))).toBe(false);
      expect(frame.slice(DEMO_TOP).some((r) => r.some(Boolean))).toBe(true);
    }
  });
});
