/**
 * F — Shooter and G — Build: rows of blocks come down from the top, the cannon below fires up its
 * column. F's shot takes the nearest cell out, G's adds one under it; a row emptied (F) or filled
 * (G) is cleared, a quota of rows passes the stage, blocks reaching the cannon cost a life.
 */
import type { Button, Game } from '../engine';
import { createMatrix, HEIGHT, sprite, stamp, WIDTH, type Matrix } from '../matrix';
import { createRng, type Rng } from '../rng';
import { DEMO_TOP } from '../screen';

const CANNON = sprite(['.#.', '###']);
/** The top row of the cannon: blocks must not get this low. */
export const CANNON_ROW = HEIGHT - CANNON.height;
export const ROWS_PER_STAGE = 10;
const ROW_POINTS = 100;

export interface RowsState {
  rng: Rng;
  /** A shot adds a cell (G) instead of removing one (F). */
  adds: boolean;
  field: Matrix;
  /** The barrel's column. */
  x: number;
  /** Rows cleared in this stage. */
  rows: number;
  /** Shots fired, for the sound. */
  shots: number;
  /** Ticks since the last new row. */
  clock: number;
  lost: boolean;
}

/** Ticks between new rows; G needs fewer shots a row, so its rows come faster. */
const pushEvery = (adds: boolean) => (adds ? 6 : 8);

/** A random row with at least one cell and one gap: G's has 2–4 gaps, F's 4–7 cells. */
function newRow(rng: Rng, adds: boolean): boolean[] {
  const cells = adds ? WIDTH - 2 - rng.int(3) : 4 + rng.int(4);
  const columns = Array.from({ length: WIDTH }, (_, x) => x);
  const row = Array<boolean>(WIDTH).fill(false);
  for (let i = 0; i < cells; i++) row[columns.splice(rng.int(columns.length), 1)[0]!] = true;
  return row;
}

/** 2 rows at level 1, up to 9. */
const startRows = (level: number) => 2 + Math.floor((level - 1) / 2);

/** An empty field, the cannon in the middle. */
const blank = (adds: boolean): Omit<RowsState, 'rng'> => ({
  adds,
  field: createMatrix(),
  x: 4,
  rows: 0,
  shots: 0,
  clock: 0,
  lost: false,
});

const over = ({ lost, rows }: RowsState) => lost || rows >= ROWS_PER_STAGE;

/** The lowest block of a column, -1 if it is empty. */
function lowest(field: Matrix, x: number): number {
  let y = field.length - 1;
  while (y >= 0 && !field[y]![x]) y--;
  return y;
}

const setCell = (field: Matrix, x: number, y: number, value: boolean): Matrix =>
  field.map((row, at) => (at === y ? row.map((c, i) => (i === x ? value : c)) : row));

function fire(state: RowsState): RowsState {
  const { adds, x } = state;
  const block = lowest(state.field, x);
  const y = adds ? block + 1 : block;
  if (y < 0 || y >= CANNON_ROW) return state;
  let field = setCell(state.field, x, y, adds);
  let { rows } = state;
  if (adds && field[y]!.every(Boolean)) {
    // the rows hang from the top: those below move up
    field = [...field.filter((_, at) => at !== y), Array<boolean>(WIDTH).fill(false)];
    rows += 1;
  } else if (!adds && !field[y]!.some(Boolean)) {
    rows += 1;
  }
  return { ...state, field, rows, shots: state.shots + 1 };
}

function input(state: RowsState, button: Button): RowsState {
  if (over(state)) return state;
  if (button === 'rotate') return fire(state);
  if (button !== 'left' && button !== 'right') return state;
  const x = state.x + (button === 'left' ? -1 : 1);
  return x >= 0 && x < WIDTH ? { ...state, x } : state;
}

/** A new row on top every few ticks, or at once when nothing is left. */
function step(state: RowsState): RowsState {
  if (over(state)) return state;
  const clock = state.clock + 1;
  const empty = !state.field.some((row) => row.some(Boolean));
  if (!empty && clock < pushEvery(state.adds)) return { ...state, clock };
  const field = [newRow(state.rng, state.adds), ...state.field.slice(0, -1)];
  const lost = field.slice(CANNON_ROW).some((row) => row.some(Boolean));
  return { ...state, field, lost, clock: 0 };
}

const view = ({ field, x }: RowsState): { matrix: Matrix } => ({
  matrix: stamp(field, CANNON, x - 1, CANNON_ROW),
});

// The demo: the cannon works through the gaps of one row, played by the rules above
const DEMO_LAP = 16;
const DEMO_GAPS = [2, 4, 5, 7];
const demoRow = (cells: string) => [...cells].map((c) => c === '#');

function demo(adds: boolean, frame: number): Matrix {
  const field = createMatrix().map((row, y) => {
    if (y === DEMO_TOP) return demoRow('#.#.##.#.#');
    // F shoots these cells away, G fills the gaps between the others
    if (y === DEMO_TOP + 1) return demoRow(adds ? '##.#..#.##' : '..#.##.#..');
    return [...row];
  });
  let state: RowsState = { ...blank(adds), field, rng: createRng(0) };
  let target = 0;
  for (let at = 0; at < frame % DEMO_LAP; at++) {
    const column = DEMO_GAPS[target];
    if (column === undefined) break;
    if (state.x === column) {
      state = fire(state);
      target++;
    } else {
      state = input(state, state.x < column ? 'right' : 'left');
    }
  }
  return view(state).matrix;
}

const rowsGame = (id: string, adds: boolean): Game<RowsState> => ({
  id,
  variants: 1,
  init({ level }, rng) {
    const top = Array.from({ length: startRows(level) }, () => newRow(rng, adds));
    return { ...blank(adds), rng, field: [...top, ...createMatrix().slice(top.length)] };
  },
  input,
  step,
  view,
  result: (state) => ({
    score: state.rows * ROW_POINTS,
    status: state.lost ? 'lost' : state.rows >= ROWS_PER_STAGE ? 'cleared' : 'running',
  }),
  demo: (frame) => demo(adds, frame),
  sound(before, after) {
    if (after.lost && !before.lost) return 'crash';
    if (after.rows > before.rows) return 'line';
    return after.shots > before.shots ? 'fire' : undefined;
  },
});

export const shooter = rowsGame('F', false);
export const build = rowsGame('G', true);
