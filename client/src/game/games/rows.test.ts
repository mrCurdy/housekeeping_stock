import { describe, expect, it } from 'vitest';
import { advance, createEngine, LIVES, press, tickMs, type Engine, type Game } from '../engine';
import { createMatrix, HEIGHT, WIDTH, type Matrix } from '../matrix';
import { letter } from '../letters';
import { createRng } from '../rng';
import { DEMO_TOP } from '../screen';
import { defaultSaved } from '../storage';
import { build, CANNON_ROW, ROWS_PER_STAGE, shooter, type RowsState } from './rows';
import { GAMES } from '.';

const init = (game: Game<RowsState>, level = 1, seed = 1) =>
  game.init({ speed: 1, level, variant: 0 }, createRng(seed));
const text = (row: readonly boolean[] | undefined) =>
  (row ?? []).map((c) => (c ? '#' : '.')).join('');
const lit = (matrix: Matrix) => matrix.flat().filter(Boolean).length;
/** A field with the given rows, by row number. */
const matrixOf = (rows: Record<number, string>): Matrix =>
  createMatrix().map((row, y) => row.map((_, x) => rows[y]?.[x] === '#'));
const field = (
  game: Game<RowsState>,
  rows: Record<number, string>,
  patch: Partial<RowsState> = {},
): RowsState => ({ ...init(game), field: matrixOf(rows), x: 4, clock: 0, ...patch });

/** Ticks until a new row has come down. */
const push = (game: Game<RowsState>, state: RowsState): RowsState => {
  let next = state;
  for (let i = 0; i < 100 && next.field === state.field; i++) next = game.step(next);
  return next;
};

const playing = (game: Game<RowsState>): Engine => {
  let engine = createEngine([game as never], defaultSaved(), 5);
  engine = press({ ...engine, reduced: true }, 'power');
  return press(engine, 'start');
};
const withState = (engine: Engine, state: RowsState): Engine => ({
  ...engine,
  run: { ...engine.run!, state },
});

describe.each([
  ['F', shooter, 5],
  ['G', build, 6],
] as const)('game %s', (id, game, index) => {
  it('is in the menu with its letter', () => {
    expect(GAMES[index]).toBe(game);
    expect(game.id).toBe(id);
    expect(game.variants).toBe(1);
    expect(letter(id).cells.length).toBeGreaterThan(0);
  });

  it('starts with rows at the top, more at a higher level, and the cannon below', () => {
    const rowsAt = (level: number) =>
      init(game, level).field.filter((row) => row.some(Boolean)).length;
    expect(rowsAt(1)).toBe(2);
    expect(rowsAt(15)).toBe(9);
    for (const row of init(game, 15).field.slice(0, 9)) {
      expect(row.some(Boolean) && !row.every(Boolean)).toBe(true);
    }
    const state = init(game);
    const { matrix } = game.view(state);
    expect(text(matrix[HEIGHT - 2])).toBe('....#.....');
    expect(text(matrix[HEIGHT - 1])).toBe('...###....');
  });

  it('moves the cannon left and right up to the walls', () => {
    const state = field(game, {});
    expect(game.input(state, 'left').x).toBe(3);
    expect(game.input(state, 'right').x).toBe(5);
    const left = { ...state, x: 0 };
    expect(game.input(left, 'left')).toBe(left);
    const right = { ...state, x: WIDTH - 1 };
    expect(game.input(right, 'right')).toBe(right);
    expect(game.input(state, 'up')).toBe(state);
    expect(text(game.view(left).matrix[HEIGHT - 1])).toBe('##........');
  });

  it('brings a new row down from the top every few ticks', () => {
    const state = field(game, { 0: '#.........' });
    const next = game.step(state);
    expect(next.field).toEqual(state.field);
    const pushed = push(game, state);
    expect(text(pushed.field[1])).toBe('#.........');
    expect(pushed.field[0]!.some(Boolean)).toBe(true);
    expect(pushed.field[0]!.every(Boolean)).toBe(false);
  });

  it('brings a row at once when the field is empty', () => {
    const next = game.step(field(game, {}));
    expect(next.field[0]!.some(Boolean)).toBe(true);
  });

  it('is lost when the blocks reach the cannon', () => {
    const before = field(game, { [CANNON_ROW - 1]: '#.........' });
    expect(game.result(before).status).toBe('running');
    const after = push(game, before);
    expect(game.result(after).status).toBe('lost');
    expect(game.sound?.({ ...before, clock: 5 }, after)).toBe('crash');
    expect(game.step(after)).toBe(after);
    expect(game.input(after, 'left')).toBe(after);
  });

  it('costs a life each time, and the game ends with the last', () => {
    let engine = playing(game);
    const doomed = field(game, { [CANNON_ROW - 1]: '#.........' }, { clock: 100 });
    for (let lives = LIVES - 1; lives > 0; lives--) {
      engine = advance(withState(engine, doomed), tickMs(1));
      expect(engine.run!.lives).toBe(lives);
      expect(engine.cue?.name).toBe('crash');
    }
    engine = advance(withState(engine, doomed), tickMs(1));
    expect(engine.mode).toBe('over');
  });

  it('has a moving demo in the lower part', () => {
    const frames = Array.from({ length: 40 }, (_, i) => game.demo(i));
    expect(new Set(frames.map((f) => JSON.stringify(f))).size).toBeGreaterThan(5);
    for (const frame of frames) {
      expect(frame.slice(0, DEMO_TOP).some((r) => r.some(Boolean))).toBe(false);
      expect(frame.slice(DEMO_TOP).some((r) => r.some(Boolean))).toBe(true);
    }
  });
});

describe('shooter', () => {
  it('removes the nearest cell of the column with a shot', () => {
    const before = field(shooter, { 0: '....##....', 1: '....#.....' });
    const after = shooter.input(before, 'rotate');
    expect(text(after.field[1])).toBe('..........');
    expect(text(after.field[0])).toBe('....##....');
    expect(lit(after.field)).toBe(lit(before.field) - 1);
  });

  it('does nothing when the column is empty', () => {
    const state = field(shooter, { 0: '#.........' });
    expect(shooter.input(state, 'rotate')).toBe(state);
  });

  it('clears a row by shooting its last cell, and scores', () => {
    const before = field(shooter, { 0: '##........', 1: '....#.....' });
    const after = shooter.input(before, 'rotate');
    expect(shooter.result(after)).toEqual({ score: 100, status: 'running' });
    expect(shooter.sound?.(before, after)).toBe('line');
    expect(text(after.field[0])).toBe('##........');
    const shot = shooter.input(after, 'left');
    expect(shooter.sound?.(after, shot)).toBeUndefined();
    const fired = shooter.input({ ...after, x: 0 }, 'rotate');
    expect(shooter.sound?.(after, fired)).toBe('fire');
  });

  it('passes the stage with the quota of rows', () => {
    const before = field(shooter, { 0: '....#.....' }, { rows: ROWS_PER_STAGE - 1 });
    expect(shooter.result(shooter.input(before, 'rotate')).status).toBe('cleared');

    const engine = press(withState(playing(shooter), before), 'rotate');
    expect(engine.run!.speed).toBe(2);
    expect(engine.run!.lives).toBe(LIVES);
    expect(engine.run!.banked).toBe(ROWS_PER_STAGE * 100);
    expect((engine.run!.state as RowsState).rows).toBe(0);
  });
});

describe('build', () => {
  it('adds a cell under the nearest block of the column with a shot', () => {
    const before = field(build, { 0: '....#.....', 1: '....#.....' });
    const after = build.input(before, 'rotate');
    expect(text(after.field[2])).toBe('....#.....');
    expect(lit(after.field)).toBe(lit(before.field) + 1);
    expect(build.sound?.(before, after)).toBe('fire');
  });

  it('sends the cell to the top of an empty column', () => {
    const after = build.input(field(build, {}), 'rotate');
    expect(text(after.field[0])).toBe('....#.....');
  });

  it('cannot add a cell on the cannon row', () => {
    const state = field(build, { [CANNON_ROW - 1]: '....#.....' });
    expect(build.input(state, 'rotate')).toBe(state);
  });

  it('clears a full row, pulls up the rows below, and scores', () => {
    const before = field(build, {
      0: '.#########',
      1: '####.#####',
      2: '#.........',
    });
    const after = build.input(before, 'rotate');
    expect(text(after.field[0])).toBe('.#########');
    expect(text(after.field[1])).toBe('#.........');
    expect(text(after.field[2])).toBe('..........');
    expect(build.result(after)).toEqual({ score: 100, status: 'running' });
    expect(build.sound?.(before, after)).toBe('line');
  });

  it('passes the stage with the quota of rows', () => {
    const before = field(
      build,
      { 0: '####.#####', 1: '....#.....' },
      { rows: ROWS_PER_STAGE - 1, x: 0 },
    );
    // column 0 of row 1 is empty: not full yet
    expect(build.result(build.input(before, 'rotate')).status).toBe('running');
    const last = field(build, { 0: '####.#####' }, { rows: ROWS_PER_STAGE - 1 });
    // the column is empty, so the cell goes up into the gap of the top row
    expect(build.result(build.input(last, 'rotate')).status).toBe('cleared');
  });
});
