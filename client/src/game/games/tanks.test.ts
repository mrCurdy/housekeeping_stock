import { describe, expect, it } from 'vitest';
import { advance, createEngine, LIVES, press, tickMs, type Engine } from '../engine';
import type { Matrix } from '../matrix';
import { createRng } from '../rng';
import { DEMO_TOP } from '../screen';
import { defaultSaved } from '../storage';
import { CORNERS, ENEMIES_PER_STAGE, MAX_SHOTS, tanks, type Enemy, type TanksState } from './tanks';
import { GAMES } from '.';

const init = (level = 1, seed = 1) => tanks.init({ speed: 1, level, variant: 0 }, createRng(seed));
const rowsOf = (matrix: Matrix) => matrix.map((r) => r.map((c) => (c ? '#' : '.')).join(''));
const status = (state: TanksState) => tanks.result(state).status;

/** No spawn due soon, and these enemies only. */
const field = (patch: Partial<TanksState> = {}): TanksState => ({ ...init(), wait: 100, ...patch });
/** An enemy that will not shoot for a while. */
const enemy = (x: number, y: number, dir: Enemy['dir'] = 'left'): Enemy => ({
  x,
  y,
  dir,
  reload: 100,
});

const playing = (): Engine => {
  let engine = createEngine([tanks as never], defaultSaved(), 5);
  engine = press({ ...engine, reduced: true }, 'power');
  return press(engine, 'start');
};
const stateOf = (engine: Engine) => engine.run!.state as TanksState;
const withState = (engine: Engine, state: TanksState): Engine => ({
  ...engine,
  run: { ...engine.run!, state },
});

describe('tanks', () => {
  it('is in the menu as B, after Blocks', () => {
    expect(GAMES[1]).toBe(tanks);
    expect(tanks.id).toBe('B');
    expect(tanks.variants).toBe(1);
  });

  it('starts at the bottom facing up', () => {
    const state = init();
    expect(state.player).toEqual({ x: 3, y: 17, dir: 'up' });
    expect(rowsOf(tanks.view(state).matrix).slice(17)).toEqual([
      '....#.....',
      '...###....',
      '...#.#....',
    ]);
  });

  it('turns and drives a cell with each arrow', () => {
    let state = field();
    state = tanks.input(state, 'up');
    expect(state.player).toEqual({ x: 3, y: 16, dir: 'up' });
    state = tanks.input(state, 'left');
    expect(state.player).toEqual({ x: 2, y: 16, dir: 'left' });
    state = tanks.input(state, 'down');
    expect(state.player).toEqual({ x: 2, y: 17, dir: 'down' });
    state = tanks.input(state, 'right');
    expect(state.player).toEqual({ x: 3, y: 17, dir: 'right' });
  });

  it('is stopped by the walls', () => {
    const turned = tanks.input(field(), 'down');
    expect(turned.player).toEqual({ x: 3, y: 17, dir: 'down' });
    expect(tanks.input(turned, 'down')).toBe(turned);
    const corner = field({ player: { x: 0, y: 0, dir: 'left' } });
    expect(tanks.input(corner, 'left')).toBe(corner);
    expect(tanks.input(corner, 'up').player).toEqual({ x: 0, y: 0, dir: 'up' });
    const right = field({ player: { x: 7, y: 5, dir: 'right' } });
    expect(tanks.input(right, 'right')).toBe(right);
  });

  it('fires the way it faces, and the bullet leaves the field', () => {
    const before = field();
    let state = tanks.input(before, 'rotate');
    expect(state.shots).toEqual([{ x: 4, y: 16, dir: 'up' }]);
    expect(tanks.sound?.(before, state)).toBe('fire');
    state = tanks.step(state);
    expect(state.shots).toEqual([{ x: 4, y: 14, dir: 'up' }]);
    for (let i = 0; i < 10; i++) state = tanks.step(state);
    expect(state.shots).toEqual([]);
    const side = tanks.input(field({ player: { x: 3, y: 10, dir: 'left' } }), 'rotate');
    expect(side.shots).toEqual([{ x: 2, y: 11, dir: 'left' }]);
  });

  it('has a limit of bullets and does not fire into a wall', () => {
    let state = field();
    for (let i = 0; i < MAX_SHOTS; i++) state = tanks.input(state, 'rotate');
    expect(state.shots).toHaveLength(MAX_SHOTS);
    expect(tanks.input(state, 'rotate')).toBe(state);
    const wall = field({ player: { x: 0, y: 5, dir: 'left' } });
    expect(tanks.input(wall, 'rotate')).toBe(wall);
  });

  it('destroys an enemy with a shot and scores', () => {
    const before = tanks.input(field({ enemies: [enemy(3, 11)] }), 'rotate');
    let state = before;
    for (let i = 0; i < 2; i++) state = tanks.step({ ...state, clock: 0 });
    expect(state.enemies).toEqual([]);
    expect(state.shots).toEqual([]);
    expect(tanks.result(state)).toEqual({ score: 100, status: 'running' });
    expect(tanks.sound?.(before, state)).toBe('eat');
  });

  it('destroys an enemy right at the muzzle', () => {
    const state = tanks.input(field({ enemies: [enemy(3, 14)] }), 'rotate');
    expect(state.enemies).toEqual([]);
    expect(state.kills).toBe(1);
  });

  it('brings enemies from the corners, more of them at a higher level', () => {
    for (const [level, most] of [
      [1, 2],
      [15, 4],
    ] as const) {
      let state = init(level);
      let seen = 0;
      for (let tick = 0; tick < 60 && status(state) === 'running'; tick++) {
        const count = state.enemies.length;
        state = tanks.step(state);
        if (state.enemies.length > count) {
          const { x, y } = state.enemies.at(-1)!;
          expect(CORNERS).toContainEqual([x, y]);
        }
        seen = Math.max(seen, state.enemies.length);
      }
      expect(seen).toBeGreaterThan(0);
      expect(seen).toBeLessThanOrEqual(most);
    }
  });

  it('brings no more enemies than the quota needs', () => {
    let state = { ...init(), kills: ENEMIES_PER_STAGE - 1 };
    for (let tick = 0; tick < 12; tick++) {
      state = tanks.step({ ...state, hostile: [] });
      expect(state.enemies.length).toBeLessThanOrEqual(1);
    }
  });

  it('keeps the enemies inside the field and apart', () => {
    for (let seed = 0; seed < 10; seed++) {
      let state = init(15, seed);
      for (let tick = 0; tick < 200; tick++) {
        // out of reach, so the game goes on
        state = tanks.step({ ...state, hostile: [], lost: false });
        state.enemies.forEach((a, i) => {
          expect(a.x >= 0 && a.x <= 7 && a.y >= 0 && a.y <= 17).toBe(true);
          for (const b of state.enemies.slice(i + 1)) {
            expect(Math.abs(a.x - b.x) >= 3 || Math.abs(a.y - b.y) >= 3).toBe(true);
          }
        });
      }
    }
  });

  it('lets the enemies fire', () => {
    const state = field({ enemies: [{ x: 0, y: 0, dir: 'down', reload: 0 }] });
    let next = state;
    for (let i = 0; i < 40 && next.hostile.length === 0; i++) next = tanks.step(next);
    expect(next.hostile.length).toBeGreaterThan(0);
  });

  it('is lost to an enemy bullet', () => {
    const before = field({ hostile: [{ x: 4, y: 15, dir: 'down' }] });
    const after = tanks.step(before);
    expect(status(after)).toBe('lost');
    expect(tanks.sound?.(before, after)).toBe('crash');
    expect(tanks.step(after)).toBe(after);
    expect(tanks.input(after, 'left')).toBe(after);
  });

  it('is lost by ramming an enemy', () => {
    const before = field({ enemies: [enemy(3, 14)] });
    const after = tanks.input(before, 'up');
    expect(status(after)).toBe('lost');
    expect(tanks.sound?.(before, after)).toBe('crash');
  });

  it('passes the stage with the quota of enemies', () => {
    const before = field({ enemies: [enemy(3, 14)], kills: ENEMIES_PER_STAGE - 1 });
    const after = tanks.input(before, 'rotate');
    expect(status(after)).toBe('cleared');
    expect(tanks.sound?.(before, after)).toBe('line');

    const engine = press(withState(playing(), before), 'rotate');
    expect(engine.run!.speed).toBe(2);
    expect(engine.run!.lives).toBe(LIVES);
    expect(engine.run!.banked).toBe(ENEMIES_PER_STAGE * 100);
    expect(stateOf(engine).kills).toBe(0);
  });

  it('costs a life with a hit, and the game ends with the last', () => {
    const doomed = field({ hostile: [{ x: 4, y: 15, dir: 'down' }] });
    let engine = playing();
    for (let lives = LIVES - 1; lives > 0; lives--) {
      engine = advance(withState(engine, doomed), tickMs(1));
      expect(engine.run!.lives).toBe(lives);
      expect(stateOf(engine).hostile).toEqual([]);
      expect(engine.cue?.name).toBe('crash');
    }
    engine = advance(withState(engine, doomed), tickMs(1));
    expect(engine.mode).toBe('over');
  });

  it('has a moving demo in the lower part', () => {
    const frames = Array.from({ length: 40 }, (_, i) => tanks.demo(i));
    expect(new Set(frames.map((f) => rowsOf(f).join())).size).toBeGreaterThan(5);
    for (const frame of frames) {
      expect(frame.slice(0, DEMO_TOP).some((r) => r.some(Boolean))).toBe(false);
      expect(frame.slice(DEMO_TOP).some((r) => r.some(Boolean))).toBe(true);
    }
  });
});
