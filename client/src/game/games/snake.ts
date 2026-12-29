/** E — Snake: eat to grow; the field's edge, an obstacle or the snake itself costs a life. */
import type { Button, Game } from '../engine';
import { createMatrix, HEIGHT, sprite, stamp, WIDTH, type Matrix } from '../matrix';
import type { Rng } from '../rng';

export type Point = readonly [x: number, y: number];
type Direction = 'left' | 'right' | 'up' | 'down';

const MOVES: Record<Direction, Point> = {
  left: [-1, 0],
  right: [1, 0],
  up: [0, -1],
  down: [0, 1],
};
const OPPOSITE: Record<Direction, Direction> = {
  left: 'right',
  right: 'left',
  up: 'down',
  down: 'up',
};

const START: readonly Point[] = [
  [2, 18],
  [1, 18],
  [0, 18],
];
/** This long passes the stage. */
export const TARGET_LENGTH = 15;
const FOOD_POINTS = 100;

type Block = readonly [x: number, y: number, width: number, height: number];

/** The obstacles of levels 1 .. 15. The bottom rows stay free for the start. */
export const MAPS: readonly (readonly Block[])[] = [
  [],
  [[3, 9, 4, 1]],
  [
    [3, 5, 4, 1],
    [3, 12, 4, 1],
  ],
  [
    [2, 6, 1, 8],
    [7, 6, 1, 8],
  ],
  [
    [2, 4, 6, 1],
    [2, 13, 6, 1],
  ],
  [[4, 5, 2, 9]],
  [
    [0, 7, 4, 1],
    [6, 12, 4, 1],
  ],
  [
    [2, 3, 2, 2],
    [6, 3, 2, 2],
    [2, 11, 2, 2],
    [6, 11, 2, 2],
  ],
  [
    [2, 4, 6, 1],
    [2, 9, 6, 1],
    [2, 14, 6, 1],
  ],
  [
    [2, 2, 1, 5],
    [7, 2, 1, 5],
    [2, 10, 1, 5],
    [7, 10, 1, 5],
    [4, 8, 2, 1],
  ],
  [
    [0, 4, 7, 1],
    [3, 10, 7, 1],
  ],
  [
    [4, 2, 2, 5],
    [4, 10, 2, 5],
    [2, 8, 1, 1],
    [7, 8, 1, 1],
  ],
  [
    [2, 2, 6, 1],
    [2, 6, 6, 1],
    [2, 10, 6, 1],
    [2, 14, 6, 1],
  ],
  [
    [2, 2, 1, 13],
    [7, 2, 1, 13],
    [4, 5, 2, 1],
    [4, 11, 2, 1],
  ],
  [
    [2, 2, 2, 2],
    [6, 2, 2, 2],
    [4, 6, 2, 2],
    [2, 10, 2, 2],
    [6, 10, 2, 2],
    [4, 14, 2, 1],
  ],
];

export interface SnakeState {
  rng: Rng;
  walls: Matrix;
  /** The head first. */
  snake: readonly Point[];
  /** Where it goes next. */
  dir: Direction;
  /** Where it went last: it cannot turn back from that. */
  moved: Direction;
  food: Point;
  lost: boolean;
}

const same = ([ax, ay]: Point, [bx, by]: Point) => ax === bx && ay === by;

function wallsOf(level: number): Matrix {
  return (MAPS[level - 1] ?? []).reduce(
    (matrix, [x, y, width, height]) =>
      stamp(matrix, sprite(Array<string>(height).fill('#'.repeat(width))), x, y),
    createMatrix(),
  );
}

/** A random cell free of walls and of the snake. */
function place(walls: Matrix, cells: readonly Point[], rng: Rng): Point {
  const free: Point[] = [];
  for (let y = 0; y < HEIGHT; y++) {
    for (let x = 0; x < WIDTH; x++) {
      if (!walls[y]![x] && !cells.some((c) => same(c, [x, y]))) free.push([x, y]);
    }
  }
  return rng.pick(free);
}

const length = ({ snake: cells }: SnakeState) => cells.length;
const over = (state: SnakeState) => state.lost || length(state) >= TARGET_LENGTH;

/** One cell ahead. */
function advance(state: SnakeState): SnakeState {
  if (over(state)) return state;
  const { walls, dir, food, rng } = state;
  const [hx, hy] = state.snake[0]!;
  const head: Point = [hx + MOVES[dir][0], hy + MOVES[dir][1]];
  const eats = same(head, food);
  // the tail moves out of the way, unless the snake grows
  const body = eats ? state.snake : state.snake.slice(0, -1);
  const outside = head[0] < 0 || head[0] >= WIDTH || head[1] < 0 || head[1] >= HEIGHT;
  if (outside || walls[head[1]]![head[0]] || body.some((c) => same(c, head))) {
    return { ...state, lost: true };
  }
  const cells = [head, ...body];
  return { ...state, snake: cells, moved: dir, food: eats ? place(walls, cells, rng) : food };
}

/** An arrow turns; the one it is heading to, or Rotate, goes a cell at once (held = faster). */
function input(state: SnakeState, button: Button): SnakeState {
  if (over(state)) return state;
  if (button === 'rotate' || button === state.dir) return advance(state);
  if (!(button in MOVES)) return state;
  const dir = button as Direction;
  return dir === OPPOSITE[state.moved] ? state : { ...state, dir };
}

function view({ walls, snake: cells, food }: SnakeState): { matrix: Matrix } {
  const dot = sprite(['#']);
  return { matrix: [...cells, food].reduce((m, [x, y]) => stamp(m, dot, x, y), walls) };
}

// The demo: the snake goes round a square and eats the food on the way
const DEMO_PATH: readonly Point[] = [
  ...[2, 3, 4, 5, 6].map((x): Point => [x, 11]),
  ...[11, 12, 13, 14, 15].map((y): Point => [7, y]),
  ...[7, 6, 5, 4, 3].map((x): Point => [x, 16]),
  ...[16, 15, 14, 13, 12].map((y): Point => [2, y]),
];
const DEMO_FOOD = 12;

function demo(frame: number): Matrix {
  const size = DEMO_PATH.length;
  const at = frame % size;
  const eaten = at >= DEMO_FOOD;
  const cells = Array.from({ length: eaten ? 4 : 3 }, (_, i) => DEMO_PATH[(at - i + size) % size]!);
  if (!eaten) cells.push(DEMO_PATH[DEMO_FOOD]!);
  return cells.reduce((m, [x, y]) => stamp(m, sprite(['#']), x, y), createMatrix());
}

export const snake: Game<SnakeState> = {
  id: 'E',
  variants: 1,
  init({ level }, rng) {
    const walls = wallsOf(level);
    const food = place(walls, START, rng);
    return { rng, walls, snake: START, dir: 'right', moved: 'right', food, lost: false };
  },
  input,
  step: advance,
  view,
  result: (state) => ({
    score: (length(state) - START.length) * FOOD_POINTS,
    status: state.lost ? 'lost' : length(state) >= TARGET_LENGTH ? 'cleared' : 'running',
  }),
  demo,
  sound(before, after) {
    if (after.lost && !before.lost) return 'crash';
    if (length(after) <= length(before)) return undefined;
    return length(after) >= TARGET_LENGTH ? 'line' : 'eat';
  },
};
