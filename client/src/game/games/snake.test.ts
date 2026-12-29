import { describe, expect, it } from 'vitest';
import { advance, createEngine, LIVES, press, tickMs, type Engine } from '../engine';
import { createMatrix, HEIGHT, WIDTH, type Matrix } from '../matrix';
import { createRng } from '../rng';
import { DEMO_TOP } from '../screen';
import { defaultSaved } from '../storage';
import { MAPS, snake, TARGET_LENGTH, type Point, type SnakeState } from './snake';
import { GAMES } from '.';

const init = (level = 1, seed = 1) => snake.init({ speed: 1, level, variant: 0 }, createRng(seed));
const lit = (matrix: Matrix) => matrix.flat().filter(Boolean).length;
const rowsOf = (matrix: Matrix) => matrix.map((r) => r.map((c) => (c ? '#' : '.')).join(''));

/** A state with the snake there (head first), heading `dir`, the food out of the way. */
const at = (cells: Point[], dir: SnakeState['dir'], food: Point = [9, 0]): SnakeState => ({
  ...init(),
  snake: cells,
  dir,
  moved: dir,
  food,
});
const row: Point[] = [
  [4, 5],
  [3, 5],
  [2, 5],
];
const status = (state: SnakeState) => snake.result(state).status;

const playing = (): Engine => {
  let engine = createEngine([snake as never], defaultSaved(), 5);
  engine = press({ ...engine, reduced: true }, 'power');
  return press(engine, 'start');
};
const stateOf = (engine: Engine) => engine.run!.state as SnakeState;
const withState = (engine: Engine, state: SnakeState): Engine => ({
  ...engine,
  run: { ...engine.run!, state },
});

describe('snake', () => {
  it('is in the menu as E, after Frogger', () => {
    expect(GAMES[4]).toBe(snake);
    expect(snake.id).toBe('E');
    expect(snake.variants).toBe(1);
  });

  it('starts three cells long with the food on a free cell', () => {
    for (let seed = 0; seed < 50; seed++) {
      const { snake: cells, food, walls } = init(15, seed);
      expect(cells).toHaveLength(3);
      expect(cells).not.toContainEqual(food);
      expect(walls[food[1]]![food[0]]).toBe(false);
    }
    expect(lit(snake.view(init()).matrix)).toBe(4);
  });

  it('moves one cell a tick and turns with the arrows', () => {
    const moved = snake.step(at(row, 'right'));
    expect(moved.snake).toEqual([
      [5, 5],
      [4, 5],
      [3, 5],
    ]);
    const up = snake.input(moved, 'up');
    expect(up.snake).toBe(moved.snake);
    expect(snake.step(up).snake[0]).toEqual([5, 4]);
  });

  it('grows by eating and gets new food', () => {
    const before = at(row, 'right', [5, 5]);
    const after = snake.step(before);
    expect(after.snake).toHaveLength(4);
    expect(after.snake[0]).toEqual([5, 5]);
    expect(after.food).not.toEqual([5, 5]);
    expect(after.snake).not.toContainEqual(after.food);
    expect(snake.result(after)).toEqual({ score: 100, status: 'running' });
    expect(snake.sound?.(before, after)).toBe('eat');
    expect(snake.sound?.(before, snake.input(before, 'up'))).toBeUndefined();
  });

  it('refuses to turn back, also between two ticks', () => {
    const state = at(row, 'right');
    expect(snake.input(state, 'left')).toBe(state);
    const up = snake.input(state, 'up');
    expect(snake.input(up, 'left')).toBe(up);
    expect(snake.step(up).snake[0]).toEqual([4, 4]);
  });

  it('goes a cell at once with rotate or the arrow it is heading to', () => {
    const state = at(row, 'right');
    expect(snake.input(state, 'rotate').snake[0]).toEqual([5, 5]);
    expect(snake.input(state, 'right').snake[0]).toEqual([5, 5]);
    expect(
      snake.input(
        at(
          [
            [4, 5],
            [4, 6],
          ],
          'up',
        ),
        'up',
      ).snake[0],
    ).toEqual([4, 4]);
  });

  it('is lost at a wall of the field', () => {
    const state = at([[WIDTH - 1, 5]], 'right');
    const after = snake.step(state);
    expect(status(after)).toBe('lost');
    expect(snake.sound?.(state, after)).toBe('crash');
    expect(snake.step(after)).toBe(after);
    expect(snake.input(after, 'up')).toBe(after);
    expect(status(snake.step(at([[0, 0]], 'up')))).toBe('lost');
    expect(status(snake.step(at([[0, HEIGHT - 1]], 'down')))).toBe('lost');
  });

  it('is lost at an obstacle of the level', () => {
    const state = init(2);
    const y = state.walls.findIndex((r) => r.some(Boolean));
    const x = state.walls[y]!.indexOf(true);
    expect(status(snake.step({ ...state, snake: [[x, y - 1]], dir: 'down', moved: 'down' }))).toBe(
      'lost',
    );
  });

  it('is lost in itself, but may follow its tail', () => {
    const square: Point[] = [
      [2, 2],
      [3, 2],
      [3, 3],
      [2, 3],
    ];
    expect(status(snake.step(at(square, 'down')))).toBe('running');
    expect(status(snake.step(at([...square, [1, 3]], 'down')))).toBe('lost');
  });

  it('passes the stage at the target length', () => {
    const long: Point[] = Array.from({ length: TARGET_LENGTH - 1 }, (_, i) =>
      i < WIDTH - 1 ? [WIDTH - 2 - i, 5] : [i - (WIDTH - 1), 6],
    );
    const before = at(long, 'right', [WIDTH - 1, 5]);
    const after = snake.step(before);
    expect(status(after)).toBe('cleared');
    expect(snake.sound?.(before, after)).toBe('line');

    const engine = advance(withState(playing(), before), tickMs(1));
    expect(engine.run!.speed).toBe(2);
    expect(engine.run!.lives).toBe(LIVES);
    expect(stateOf(engine).snake).toHaveLength(3);
    expect(engine.run!.banked).toBe((TARGET_LENGTH - 3) * 100);
  });

  it('starts the stage again after a lost life, and the game ends with the last', () => {
    let engine = playing();
    for (let lives = LIVES - 1; lives > 0; lives--) {
      engine = advance(withState(engine, at([[WIDTH - 1, 5]], 'right')), tickMs(1));
      expect(engine.run!.lives).toBe(lives);
      expect(stateOf(engine).snake).toHaveLength(3);
      expect(engine.cue?.name).toBe('crash');
    }
    engine = advance(withState(engine, at([[WIDTH - 1, 5]], 'right')), tickMs(1));
    expect(engine.mode).toBe('over');
    expect(engine.cue?.name).toBe('over');
  });

  it.each(MAPS.map((_, i) => i + 1))(
    'has a fair map at level %i: all open, no dead ends, room to start',
    (level) => {
      const state = init(level);
      const free = (x: number, y: number) => state.walls[y]?.[x] === false;
      const around = (x: number, y: number): Point[] =>
        (
          [
            [x + 1, y],
            [x - 1, y],
            [x, y + 1],
            [x, y - 1],
          ] as Point[]
        ).filter(([cx, cy]) => free(cx, cy));
      const reached = new Set<string>();
      const queue: Point[] = [state.snake[0]!];
      for (const [x, y] of queue) {
        if (reached.has(`${x},${y}`)) continue;
        reached.add(`${x},${y}`);
        queue.push(...around(x, y));
      }
      expect(reached.size).toBe(WIDTH * HEIGHT - lit(state.walls));
      for (const id of reached) {
        const [x, y] = id.split(',').map(Number) as [number, number];
        expect(around(x, y).length).toBeGreaterThan(1);
      }
      // the whole row of the start is free
      expect(state.walls[state.snake[0]![1]]!.some(Boolean)).toBe(false);
    },
  );

  it('has 15 different maps, the first one empty', () => {
    expect(MAPS).toHaveLength(15);
    expect(init(1).walls).toEqual(createMatrix());
    expect(new Set(MAPS.map((_, i) => rowsOf(init(i + 1).walls).join())).size).toBe(15);
  });

  it('has a moving demo in the lower part', () => {
    const frames = Array.from({ length: 40 }, (_, i) => snake.demo(i));
    expect(new Set(frames.map((f) => rowsOf(f).join())).size).toBeGreaterThan(5);
    for (const frame of frames) {
      expect(frame.slice(0, DEMO_TOP).some((r) => r.some(Boolean))).toBe(false);
      expect(frame.slice(DEMO_TOP).some((r) => r.some(Boolean))).toBe(true);
    }
  });
});
