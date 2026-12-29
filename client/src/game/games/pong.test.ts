import { describe, expect, it } from 'vitest';
import { advance, createEngine, LIVES, press, tickMs, type Engine } from '../engine';
import { letter } from '../letters';
import { HEIGHT, type Matrix } from '../matrix';
import { createRng } from '../rng';
import { DEMO_TOP } from '../screen';
import { defaultSaved } from '../storage';
import type { Ball } from './ball';
import { POINTS_PER_STAGE, pong, type PongState } from './pong';
import { GAMES } from '.';

const init = (level = 1, seed = 1) => pong.init({ speed: 1, level, variant: 0 }, createRng(seed));
const text = (row: readonly boolean[] | undefined) =>
  (row ?? []).map((c) => (c ? '#' : '.')).join('');
const ball = (patch: Partial<Ball>): Ball => ({
  x: 4,
  y: 10,
  dx: 1,
  dy: -1,
  every: 1,
  phase: 0,
  ...patch,
});
const state = (patch: Partial<PongState>): PongState => ({ ...init(), me: 3, cpu: 3, ...patch });

describe('ping-pong', () => {
  it('is in the menu with its letter', () => {
    expect(GAMES[7]).toBe(pong);
    expect(pong.id).toBe('I');
    expect(letter('I').cells.length).toBeGreaterThan(0);
  });

  it('starts with two paddles and waits for the serve', () => {
    const start = init();
    const { matrix } = pong.view(start);
    expect(text(matrix[0])).toBe('...####...');
    expect(text(matrix[HEIGHT - 1])).toBe('...####...');
    expect(pong.step(start)).toBe(start);
    const served = pong.input(start, 'rotate');
    expect(served.ball).toMatchObject({ y: HEIGHT - 2, dy: -1 });
    expect(pong.sound?.(start, served)).toBe('fire');
    expect(pong.input(served, 'rotate')).toBe(served);
  });

  it('moves the paddle up to the walls', () => {
    const left = state({ me: 0 });
    expect(pong.input(left, 'left')).toBe(left);
    expect(pong.input(left, 'right').me).toBe(1);
    expect(pong.input(left, 'up')).toBe(left);
  });

  it('gets faster as the rally goes on', () => {
    const rows = (hits: number) => {
      let next = state({ hits, ball: ball({ y: 17 }) });
      for (let i = 0; i < 8; i++) next = pong.step(next);
      return 17 - next.ball!.y;
    };
    expect(rows(0)).toBe(8);
    expect(rows(4)).toBe(12);
    expect(rows(20)).toBe(16);
  });

  it('has a computer that follows the ball', () => {
    let next = state({ cpu: 0, ball: ball({ x: 6, y: 9, every: 2 }) });
    for (let i = 0; i < 8; i++) next = pong.step(next);
    expect(next.cpu).toBeGreaterThan(0);
  });

  it('returns the ball at both ends', () => {
    const mine = state({ ball: ball({ y: HEIGHT - 2, dy: 1 }) });
    const after = pong.step(mine);
    expect(after.ball).toMatchObject({ dy: -1, y: HEIGHT - 3 });
    expect(after.hits).toBe(1);
    expect(pong.sound?.(mine, after)).toBe('eat');
    const theirs = pong.step(state({ ball: ball({ y: 1 }) }));
    expect(theirs.ball).toMatchObject({ dy: 1, y: 2 });
  });

  it('scores a point when the computer misses', () => {
    const before = state({ cpu: 0, hits: 5, ball: ball({ x: 8, y: 1 }) });
    const after = pong.step(before);
    expect(after.ball).toBeNull();
    expect(after.hits).toBe(0);
    expect(pong.result(after)).toEqual({ score: 100, status: 'running' });
    expect(pong.sound?.(before, after)).toBe('line');
    const last = pong.step({ ...before, points: POINTS_PER_STAGE - 1 });
    expect(pong.result(last).status).toBe('cleared');
  });

  it('costs a life when the player misses', () => {
    const before = state({ me: 0, ball: ball({ x: 7, y: HEIGHT - 2, dy: 1 }) });
    const after = pong.step(before);
    expect(pong.result(after).status).toBe('lost');
    expect(pong.sound?.(before, after)).toBe('crash');
    expect(pong.step(after)).toBe(after);

    let engine: Engine = createEngine([pong as never], defaultSaved(), 5);
    engine = press(press({ ...engine, reduced: true }, 'power'), 'start');
    engine = advance({ ...engine, run: { ...engine.run!, state: before } }, tickMs(1));
    expect(engine.run!.lives).toBe(LIVES - 1);
  });

  it('can be beaten, and a rally always ends', () => {
    // a player who never misses, using each part of the paddle in turn
    for (const level of [1, 8, 15]) {
      let next = init(level, 4);
      const rng = createRng(9);
      for (let i = 0; i < 20000 && pong.result(next).status === 'running'; i++) {
        if (!next.ball) next = pong.input(next, 'rotate');
        const at = rng.int(4);
        const wanted = next.ball!.x - at;
        // the nearest column to the wanted one that does not miss (the rng is shared: try on a copy)
        const me = [0, 1, 2, 3, 4, 5, 6]
          .sort((a, b) => Math.abs(a - wanted) - Math.abs(b - wanted))
          .find((me) => !pong.step({ ...next, me, rng: createRng(0) }).lost)!;
        next = pong.step({ ...next, me });
      }
      expect(pong.result(next).status).toBe('cleared');
    }
  });

  it('has a moving demo in the lower part', () => {
    const frames: Matrix[] = Array.from({ length: 40 }, (_, i) => pong.demo(i));
    expect(new Set(frames.map((f) => JSON.stringify(f))).size).toBeGreaterThan(10);
    for (const frame of frames) {
      expect(frame.slice(0, DEMO_TOP).some((r) => r.some(Boolean))).toBe(false);
      expect(frame.slice(DEMO_TOP).some((r) => r.some(Boolean))).toBe(true);
    }
  });
});
