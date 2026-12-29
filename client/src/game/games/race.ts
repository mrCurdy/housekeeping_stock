/**
 * C — Race: two lanes between moving edges, cars come down the road. A car gone by scores, a crash
 * costs a life, a quota of cars passes the stage.
 */
import type { Button, Game } from '../engine';
import { createMatrix, HEIGHT, sprite, stamp, WIDTH, type Matrix } from '../matrix';
import { DEMO_TOP } from '../screen';
import type { Rng } from '../rng';

const CAR = sprite(['.#.', '###', '.#.', '#.#']);
/** The left column of a car in each lane. */
const LANES = [2, 5] as const;
export type Lane = 0 | 1;
export const PLAYER_Y = HEIGHT - CAR.height;

/**
 * The least number of rows from one car to the next. With it the car in one lane has gone by before
 * the one behind it in the other lane arrives, so there is always time to change lane.
 */
export const MIN_GAP = 9;
export const CARS_PER_STAGE = 15;
const CAR_POINTS = 100;

/** The edge: 5 rows lit, 3 dark; long enough not to flash, even when accelerating. */
const EDGE_PERIOD = 8;
const EDGE_LIT = 5;

export interface RaceState {
  rng: Rng;
  level: number;
  lane: Lane;
  /** Oncoming cars, `y` = their top row. */
  cars: readonly { lane: Lane; y: number }[];
  /** Ticks until the next car. */
  wait: number;
  /** Rows the road has moved. */
  scroll: number;
  passed: number;
  lost: boolean;
}

/** Cars are closer together at a higher level: 14 .. 10 rows, plus up to 2, never under MIN_GAP. */
const gap = (level: number, rng: Rng): number =>
  Math.max(MIN_GAP, 14 - Math.floor((level - 1) / 3) + rng.int(3));

const over = ({ lost, passed }: RaceState) => lost || passed >= CARS_PER_STAGE;

const crashed = ({ lane, cars }: RaceState) =>
  cars.some((c) => c.lane === lane && c.y + CAR.height > PLAYER_Y);

/** The road moves one row. */
function drive(state: RaceState): RaceState {
  if (over(state)) return state;
  const { rng, level } = state;
  const moved = state.cars.map((c) => ({ ...c, y: c.y + 1 }));
  const cars = moved.filter((c) => c.y < HEIGHT);
  const passed = state.passed + moved.length - cars.length;
  let wait = state.wait - 1;
  if (wait <= 0) {
    cars.push({ lane: rng.int(2) as Lane, y: -CAR.height });
    wait = gap(level, rng);
  }
  const next = { ...state, cars, wait, passed, scroll: state.scroll + 1 };
  return { ...next, lost: crashed(next) };
}

/** ← → change lane; ↑ or Rotate move the road a row at once (held ↑ = faster). */
function input(state: RaceState, button: Button): RaceState {
  if (over(state)) return state;
  if (button === 'up' || button === 'rotate') return drive(state);
  if (button !== 'left' && button !== 'right') return state;
  const lane: Lane = button === 'left' ? 0 : 1;
  if (lane === state.lane) return state;
  const next = { ...state, lane };
  return { ...next, lost: crashed(next) };
}

/** Both edges of the road, from row `top` down. */
function road(scroll: number, top = 0): Matrix {
  return createMatrix().map((row, y) => {
    const lit = y >= top && (((y - scroll) % EDGE_PERIOD) + EDGE_PERIOD) % EDGE_PERIOD < EDGE_LIT;
    return row.map((_, x) => lit && (x === 0 || x === WIDTH - 1));
  });
}

function view({ lane, cars, scroll }: RaceState): { matrix: Matrix } {
  const all = [...cars, { lane, y: PLAYER_Y }];
  return { matrix: all.reduce((m, c) => stamp(m, CAR, LANES[c.lane], c.y), road(scroll)) };
}

// The demo: a car comes down, the player moves to the other lane, and again from the other side
const DEMO_LAP = 16;

function demo(frame: number): Matrix {
  const theirs = (Math.floor(frame / DEMO_LAP) % 2) as Lane;
  const at = frame % DEMO_LAP;
  const mine: Lane = at < 2 ? theirs : theirs === 0 ? 1 : 0;
  const y = DEMO_TOP - 1 + at;
  // the other car shows only from DEMO_TOP down
  const other = stamp(createMatrix(), CAR, LANES[theirs], y);
  const lower = road(frame, DEMO_TOP).map((row, r) =>
    row.map((cell, x) => cell || (r >= DEMO_TOP && other[r]![x]!)),
  );
  return stamp(lower, CAR, LANES[mine], PLAYER_Y);
}

export const race: Game<RaceState> = {
  id: 'C',
  variants: 1,
  init({ level }, rng) {
    return { rng, level, lane: 0, cars: [], wait: 1, scroll: 0, passed: 0, lost: false };
  },
  input,
  step: drive,
  view,
  result: (state) => ({
    score: state.passed * CAR_POINTS,
    status: state.lost ? 'lost' : state.passed >= CARS_PER_STAGE ? 'cleared' : 'running',
  }),
  demo,
  sound(before, after) {
    if (after.lost && !before.lost) return 'crash';
    if (after.passed <= before.passed) return undefined;
    return after.passed >= CARS_PER_STAGE ? 'line' : 'eat';
  },
};
