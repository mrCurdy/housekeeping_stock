import { describe, expect, it } from 'vitest';
import { advance, createEngine, LIVES, press, tickMs, type Engine } from '../engine';
import type { Matrix } from '../matrix';
import { createRng } from '../rng';
import { DEMO_TOP } from '../screen';
import { defaultSaved } from '../storage';
import { CARS_PER_STAGE, MIN_GAP, PLAYER_Y, race, type RaceState } from './race';
import { GAMES } from '.';

const init = (level = 1, seed = 1) => race.init({ speed: 1, level, variant: 0 }, createRng(seed));
const rowsOf = (matrix: Matrix) => matrix.map((r) => r.map((c) => (c ? '#' : '.')).join(''));
const status = (state: RaceState) => race.result(state).status;

/** The player in `lane`, with just these cars and no spawn due soon. */
const at = (lane: 0 | 1, cars: RaceState['cars'] = [], passed = 0): RaceState => ({
  ...init(),
  lane,
  cars,
  passed,
  wait: 100,
});

const playing = (): Engine => {
  let engine = createEngine([race as never], defaultSaved(), 5);
  engine = press({ ...engine, reduced: true }, 'power');
  return press(engine, 'start');
};
const stateOf = (engine: Engine) => engine.run!.state as RaceState;
const withState = (engine: Engine, state: RaceState): Engine => ({
  ...engine,
  run: { ...engine.run!, state },
});

/** Changes lane when the own one is threatened and the other is free. */
function drive(state: RaceState): RaceState {
  const danger = (lane: number) => state.cars.some((c) => c.lane === lane && c.y >= PLAYER_Y - 4);
  if (!danger(state.lane) || danger(1 - state.lane)) return state;
  return race.input(state, state.lane === 0 ? 'right' : 'left');
}

describe('race', () => {
  it('is in the menu as C, between Tanks and Frogger', () => {
    expect(GAMES[2]).toBe(race);
    expect(race.id).toBe('C');
    expect(race.variants).toBe(1);
  });

  it('draws the edges of the road and the car at the bottom', () => {
    const rows = rowsOf(race.view(at(0)).matrix);
    expect(rows.slice(PLAYER_Y).map((r) => r.slice(1, 9))).toEqual([
      '..#.....',
      '.###....',
      '..#.....',
      '.#.#....',
    ]);
    expect(rows.every((r) => r[0] === r[9])).toBe(true);
    expect(rows.some((r) => r[0] === '#')).toBe(true);
    expect(rows.some((r) => r[0] === '.')).toBe(true);
    const next = rowsOf(race.view(race.step(at(0))).matrix);
    expect(next.slice(1).map((r) => r[0])).toEqual(rows.slice(0, -1).map((r) => r[0]));
  });

  it('brings the cars down a row a tick', () => {
    const state = race.step(at(0, [{ lane: 1, y: 2 }]));
    expect(state.cars).toEqual([{ lane: 1, y: 3 }]);
  });

  it.each(Array.from({ length: 15 }, (_, i) => i + 1))(
    'always leaves a way through at level %i',
    (level) => {
      for (let seed = 0; seed < 10; seed++) {
        let state = init(level, seed);
        for (let tick = 0; tick < 400; tick++) {
          state = race.step(drive(state));
          expect(state.lost).toBe(false);
          const ys = state.cars.map((c) => c.y).sort((a, b) => a - b);
          ys.slice(1).forEach((y, i) => expect(y - ys[i]!).toBeGreaterThanOrEqual(MIN_GAP));
          // the stage would be over: keep the road going
          state = { ...state, passed: 0 };
        }
      }
    },
  );

  it('changes lane with the arrows', () => {
    const state = at(0);
    expect(race.input(state, 'left')).toBe(state);
    const right = race.input(state, 'right');
    expect(right.lane).toBe(1);
    expect(race.input(right, 'left').lane).toBe(0);
    expect(race.input(state, 'down')).toBe(state);
  });

  it('accelerates a row at once with up or rotate', () => {
    const state = at(0, [{ lane: 1, y: 2 }]);
    expect(race.input(state, 'up').cars).toEqual([{ lane: 1, y: 3 }]);
    expect(race.input(state, 'rotate').cars).toEqual([{ lane: 1, y: 3 }]);
  });

  it('crashes into a car ahead', () => {
    const state = at(0, [{ lane: 0, y: PLAYER_Y - 4 }]);
    expect(status(state)).toBe('running');
    const after = race.step(state);
    expect(status(after)).toBe('lost');
    expect(race.sound?.(state, after)).toBe('crash');
    expect(race.step(after)).toBe(after);
    expect(race.input(after, 'right')).toBe(after);
  });

  it('crashes by changing lane into a car alongside', () => {
    const state = at(0, [{ lane: 1, y: PLAYER_Y }]);
    const after = race.input(state, 'right');
    expect(status(after)).toBe('lost');
    expect(race.sound?.(state, after)).toBe('crash');
  });

  it('gives points for a car that has gone by', () => {
    const state = at(1, [{ lane: 0, y: 19 }]);
    const after = race.step(state);
    expect(after.cars).toEqual([]);
    expect(race.result(after)).toEqual({ score: 100, status: 'running' });
    expect(race.sound?.(state, after)).toBe('eat');
    expect(race.sound?.(at(1), race.input(at(1), 'left'))).toBeUndefined();
  });

  it('passes the stage with the quota of cars', () => {
    const before = at(1, [{ lane: 0, y: 19 }], CARS_PER_STAGE - 1);
    const after = race.step(before);
    expect(status(after)).toBe('cleared');
    expect(race.sound?.(before, after)).toBe('line');

    const engine = advance(withState(playing(), before), tickMs(1));
    expect(engine.run!.speed).toBe(2);
    expect(engine.run!.lives).toBe(LIVES);
    expect(engine.run!.banked).toBe(CARS_PER_STAGE * 100);
    expect(stateOf(engine).passed).toBe(0);
  });

  it('costs a life with a crash, and the game ends with the last', () => {
    const doomed = at(0, [{ lane: 0, y: PLAYER_Y - 4 }]);
    let engine = playing();
    for (let lives = LIVES - 1; lives > 0; lives--) {
      engine = advance(withState(engine, doomed), tickMs(1));
      expect(engine.run!.lives).toBe(lives);
      expect(stateOf(engine).cars).toEqual([]);
      expect(engine.cue?.name).toBe('crash');
    }
    engine = advance(withState(engine, doomed), tickMs(1));
    expect(engine.mode).toBe('over');
    expect(engine.cue?.name).toBe('over');
  });

  it('has a moving demo in the lower part', () => {
    const frames = Array.from({ length: 40 }, (_, i) => race.demo(i));
    expect(new Set(frames.map((f) => rowsOf(f).join())).size).toBeGreaterThan(5);
    for (const frame of frames) {
      expect(frame.slice(0, DEMO_TOP).some((r) => r.some(Boolean))).toBe(false);
      expect(frame.slice(DEMO_TOP).some((r) => r.some(Boolean))).toBe(true);
    }
  });
});
