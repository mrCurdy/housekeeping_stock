/**
 * D — Frogger: cross the road and the river to the homes in the far bank, a cell a press. A car
 * knocks the frog out; in the river it has to stand on a log, which carries it. All homes filled
 * pass the stage; each frog has a time limit.
 */
import type { Button, Game } from '../engine';
import { createMatrix, HEIGHT, WIDTH, type Matrix } from '../matrix';
import type { Rng } from '../rng';
import { DEMO_TOP } from '../screen';

/*
 * Rows: 0–1 the far bank with the homes, 2–8 the river, 9 the middle strip, 10–17 the road,
 * 18 the start, 19 the time left.
 */
const HOME_ROW = 1;
const RIVER_TOP = 2;
const RIVER_BOTTOM = 8;
const ROAD_TOP = 10;
const ROAD_BOTTOM = 17;
export const START = 18;
const TIMER_ROW = HEIGHT - 1;

/** The columns of the homes. */
export const HOMES: readonly number[] = [1, 3, 6, 8];
const HOME_POINTS = 100;
/** Ticks for one frog. */
export const TIME = 200;
const START_X = 4;

export interface Lane {
  /** One period of the lane along x, `#` = a car or a log. */
  pattern: string;
  dir: 1 | -1;
  /** Ticks per cell. */
  every: number;
  /** Cells moved. */
  shift: number;
}

export interface FroggerState {
  /** By row; `null` = a row that stands still. */
  lanes: readonly (Lane | null)[];
  frog: { x: number; y: number };
  /** By `HOMES`. */
  homes: readonly boolean[];
  time: number;
  tick: number;
  lost: boolean;
}

const mod = (n: number, m: number) => ((n % m) + m) % m;
const isRiver = (y: number) => y >= RIVER_TOP && y <= RIVER_BOTTOM;
const isRoad = (y: number) => y >= ROAD_TOP && y <= ROAD_BOTTOM;

const occupied = ({ pattern, shift }: Lane, x: number): boolean =>
  pattern[mod(x - shift, pattern.length)] === '#';

const cellsOf = (lane: Lane): boolean[] =>
  Array.from({ length: WIDTH }, (_, x) => occupied(lane, x));

/** A higher level: longer cars, closer together; shorter logs. */
function makeLane(row: number, level: number, rng: Rng): Lane | null {
  const dir = row % 2 === 0 ? 1 : -1;
  if (isRoad(row)) {
    const car = '#'.repeat(level <= 5 ? 1 : 2);
    const pattern = car.padEnd(level <= 10 ? 6 : 4, '.');
    return { pattern, dir, every: 2 + (row % 2), shift: rng.int(pattern.length) };
  }
  if (isRiver(row)) {
    const log = level <= 5 ? 4 : level <= 10 ? 3 : 2;
    const pattern = '#'.repeat(log).padEnd(log + 3, '.');
    return { pattern, dir, every: 3 + (row % 2), shift: rng.int(pattern.length) };
  }
  return null;
}

const newFrog = () => ({ x: START_X, y: START });

const filled = ({ homes }: FroggerState) => homes.every(Boolean);
const over = (state: FroggerState) => state.lost || filled(state);

/** Off the field, under a car, in the water or out of time. */
function dead({ frog: { x, y }, lanes, time }: FroggerState): boolean {
  if (time <= 0 || x < 0 || x >= WIDTH) return true;
  const lane = lanes[y];
  if (!lane) return false;
  return isRiver(y) ? !occupied(lane, x) : occupied(lane, x);
}

const check = (state: FroggerState): FroggerState => ({ ...state, lost: dead(state) });

/** The lanes move, a log takes the frog along, and the time runs. */
function step(state: FroggerState): FroggerState {
  if (over(state)) return state;
  const tick = state.tick + 1;
  const lanes = state.lanes.map((l) =>
    l && tick % l.every === 0 ? { ...l, shift: l.shift + l.dir } : l,
  );
  const { x, y } = state.frog;
  const lane = lanes[y];
  const carried = isRiver(y) && lane && lane !== state.lanes[y];
  const frog = carried ? { x: x + lane.dir, y } : state.frog;
  return check({ ...state, tick, lanes, frog, time: state.time - 1 });
}

/** From the river into the bank: an open home takes the frog, anything else is a wall. */
function goHome(state: FroggerState): FroggerState {
  const home = HOMES.indexOf(state.frog.x);
  if (home < 0 || state.homes[home]) return { ...state, lost: true };
  const homes = state.homes.map((full, i) => full || i === home);
  return { ...state, homes, frog: newFrog(), time: TIME };
}

const MOVES: Partial<Record<Button, readonly [number, number]>> = {
  left: [-1, 0],
  right: [1, 0],
  up: [0, -1],
  down: [0, 1],
};

function input(state: FroggerState, button: Button): FroggerState {
  const move = MOVES[button];
  if (!move || over(state)) return state;
  const x = state.frog.x + move[0];
  const y = state.frog.y + move[1];
  if (x < 0 || x >= WIDTH || y > START) return state;
  if (y === HOME_ROW) return goHome(state);
  return check({ ...state, frog: { x, y } });
}

/** The far bank; a filled home is lit in its row. */
function bank(homes: readonly boolean[]): boolean[][] {
  return [0, HOME_ROW].map((y) =>
    Array.from({ length: WIDTH }, (_, x) => {
      const home = HOMES.indexOf(x);
      return home < 0 || (y === HOME_ROW && homes[home] === true);
    }),
  );
}

/** Cars and logs are lit; the frog is lit too, but on a log it is the dark cell. */
function view({ lanes, frog, homes, time }: FroggerState): { matrix: Matrix } {
  const matrix = lanes.map((l) => (l ? cellsOf(l) : Array<boolean>(WIDTH).fill(false)));
  matrix.splice(0, 2, ...bank(homes));
  const left = Math.ceil((time * WIDTH) / TIME);
  matrix[TIMER_ROW] = matrix[TIMER_ROW]!.map((_, x) => x < left);
  const row = matrix[frog.y];
  if (row && frog.x >= 0 && frog.x < WIDTH) row[frog.x] = !isRiver(frog.y);
  return { matrix };
}

// The demo: the frog hops up through the traffic
const DEMO_CARS: Record<number, Lane> = {
  11: { pattern: '####..', dir: 1, every: 1, shift: 0 },
  13: { pattern: '##....', dir: -1, every: 1, shift: 2 },
  15: { pattern: '##....', dir: 1, every: 1, shift: 4 },
  17: { pattern: '##....', dir: -1, every: 1, shift: 0 },
};

function demo(frame: number): Matrix {
  const y = TIMER_ROW - (Math.floor(frame / 2) % (TIMER_ROW - DEMO_TOP));
  return createMatrix().map((row, r) => {
    const lane = DEMO_CARS[r];
    const cells = lane ? cellsOf({ ...lane, shift: lane.shift + lane.dir * frame }) : [...row];
    if (r === DEMO_TOP) return cells.map((_, x) => !HOMES.includes(x));
    if (r === y) cells[START_X] = true;
    return cells;
  });
}

export const frogger: Game<FroggerState> = {
  id: 'D',
  variants: 1,
  once: ['left', 'right', 'up', 'down'],
  init({ level }, rng) {
    return {
      lanes: Array.from({ length: HEIGHT }, (_, row) => makeLane(row, level, rng)),
      frog: newFrog(),
      homes: HOMES.map(() => false),
      time: TIME,
      tick: 0,
      lost: false,
    };
  },
  input,
  step,
  view,
  result: (state) => ({
    score: state.homes.filter(Boolean).length * HOME_POINTS,
    status: state.lost ? 'lost' : filled(state) ? 'cleared' : 'running',
  }),
  demo,
  sound(before, after) {
    if (after.lost && !before.lost) return 'crash';
    if (after.homes === before.homes) return undefined;
    return filled(after) ? 'line' : 'eat';
  },
};
