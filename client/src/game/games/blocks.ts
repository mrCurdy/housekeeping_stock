/**
 * A — Blocks: pieces of four cells fall, a full row clears, the level is the garbage at the start.
 * Variants: 0 classic, 1 new pieces too, 2 a garbage row rises every few pieces, 3 both.
 */
import type { Button, Game } from '../engine';
import {
  clearLines,
  collides,
  createMatrix,
  HEIGHT,
  rotate,
  sprite,
  stamp,
  WIDTH,
  type Matrix,
  type Sprite,
} from '../matrix';
import type { Rng } from '../rng';

/** I, O, T, S, Z, J, L as they appear. */
export const PIECES: readonly Sprite[] = [
  ['####'],
  ['##', '##'],
  ['###', '.#.'],
  ['.##', '##.'],
  ['##.', '.##'],
  ['#..', '###'],
  ['..#', '###'],
].map(sprite);

/** A dot, a bar of two, a corner, a cross and a cup: only in the variants with new pieces. */
export const EXTRA_PIECES: readonly Sprite[] = [
  ['#'],
  ['##'],
  ['#.', '##'],
  ['.#.', '###', '.#.'],
  ['#.#', '###'],
].map(sprite);

const ALL_PIECES: readonly Sprite[] = [...PIECES, ...EXTRA_PIECES];
const piecesOf = (variant: number) => (variant === 1 || variant === 3 ? ALL_PIECES : PIECES);
const rises = (variant: number) => variant >= 2;
/** Landed pieces between two rising rows. */
export const RISE_EVERY = 8;

/** For 0 .. 4 rows cleared at once. */
const POINTS = [0, 100, 300, 700, 1500];
/** Columns a turned piece tries, nearest first, to get off a wall or a neighbour. */
const KICKS = [0, -1, 1, -2, 2];

export interface BlocksState {
  rng: Rng;
  /** The landed cells. */
  matrix: Matrix;
  piece: { sprite: Sprite; x: number; y: number };
  next: Sprite;
  score: number;
  /** Rows cleared so far. */
  lines: number;
  variant: number;
  /** Pieces landed so far. */
  pieces: number;
  over: boolean;
}

type Piece = BlocksState['piece'];

const spawn = (s: Sprite): Piece => ({ sprite: s, x: Math.floor((WIDTH - s.width) / 2), y: 0 });

const fits = (matrix: Matrix, { sprite: s, x, y }: Piece) => !collides(matrix, s, x, y);

/** A row with at least one hole and one cell. */
function garbageRow(rng: Rng): boolean[] {
  const cells = Array.from({ length: WIDTH }, () => rng.int(2) === 1);
  const hole = rng.int(WIDTH);
  cells[hole] = false;
  cells[(hole + 1 + rng.int(WIDTH - 1)) % WIDTH] = true;
  return cells;
}

/** `rows` rows of garbage at the bottom. */
const garbage = (rows: number, rng: Rng): Matrix =>
  createMatrix().map((row, y) => (y < HEIGHT - rows ? row : garbageRow(rng)));

/** The state with the piece moved there, or the same state if it is in the way. */
function move(state: BlocksState, piece: Piece): BlocksState {
  return fits(state.matrix, piece) ? { ...state, piece } : state;
}

const shifted = (piece: Piece, dx: number, dy: number): Piece => ({
  ...piece,
  x: piece.x + dx,
  y: piece.y + dy,
});

/** Turns around the middle of the piece. */
function turn(state: BlocksState): BlocksState {
  const { sprite: from, x, y } = state.piece;
  const to = rotate(from);
  const dx = Math.trunc((from.width - to.width) / 2);
  const dy = Math.trunc((from.height - to.height) / 2);
  for (const kick of KICKS) {
    const piece = { sprite: to, x: x + dx + kick, y: Math.max(0, y + dy) };
    if (fits(state.matrix, piece)) return { ...state, piece };
  }
  return state;
}

/**
 * The piece stays where it is, full rows go, in a rising variant the stack may move up a row (a
 * cell pushed out of the top ends the game) and the next piece comes.
 */
function lock(state: BlocksState): BlocksState {
  const { sprite: landed, x, y } = state.piece;
  const { matrix, cleared } = clearLines(stamp(state.matrix, landed, x, y));
  const pieces = state.pieces + 1;
  const rise = rises(state.variant) && pieces % RISE_EVERY === 0;
  const pushedOut = rise && matrix[0]!.some(Boolean);
  const stack = rise ? [...matrix.slice(1), garbageRow(state.rng)] : matrix;
  const piece = spawn(state.next);
  return {
    ...state,
    matrix: stack,
    pieces,
    piece,
    next: state.rng.pick(piecesOf(state.variant)),
    score: state.score + POINTS[cleared]!,
    lines: state.lines + cleared,
    over: pushedOut || !fits(stack, piece),
  };
}

function fall(state: BlocksState): BlocksState {
  const moved = move(state, shifted(state.piece, 0, 1));
  return moved === state ? lock(state) : moved;
}

function drop(state: BlocksState): BlocksState {
  let { piece } = state;
  while (fits(state.matrix, shifted(piece, 0, 1))) piece = shifted(piece, 0, 1);
  return lock({ ...state, piece });
}

function input(state: BlocksState, button: Button): BlocksState {
  if (state.over) return state;
  switch (button) {
    case 'left':
      return move(state, shifted(state.piece, -1, 0));
    case 'right':
      return move(state, shifted(state.piece, 1, 0));
    case 'down':
      return fall(state);
    case 'up':
      return drop(state);
    case 'rotate':
      return turn(state);
    default:
      return state;
  }
}

// The demo: a square falls into the gap, two rows clear and what was above them comes down
const DEMO_FLOOR = ['##......##', '####..####', '####..####'].reduce(
  (matrix, row, i) => stamp(matrix, sprite([row]), 0, HEIGHT - 3 + i),
  createMatrix(),
);
const DEMO_FALL = 10;
const DEMO_FRAMES = DEMO_FALL + 5;

function demo(frame: number): Matrix {
  const at = frame % DEMO_FRAMES;
  const square = PIECES[1]!;
  const landed = stamp(DEMO_FLOOR, square, 4, HEIGHT - 2);
  if (at >= DEMO_FALL) return clearLines(landed).matrix;
  return stamp(DEMO_FLOOR, square, 4, HEIGHT - 1 - DEMO_FALL + at);
}

export const blocks: Game<BlocksState> = {
  id: 'A',
  variants: 4,
  // a held key must not drop the pieces that follow
  once: ['up'],
  init({ level, variant }, rng) {
    const matrix = garbage(level - 1, rng);
    const piece = spawn(rng.pick(piecesOf(variant)));
    const next = rng.pick(piecesOf(variant));
    const over = !fits(matrix, piece);
    return { rng, matrix, piece, next, variant, pieces: 0, score: 0, lines: 0, over };
  },
  input,
  step: (state) => (state.over ? state : fall(state)),
  view: ({ matrix, piece, next }) => ({
    matrix: stamp(matrix, piece.sprite, piece.x, piece.y),
    next,
  }),
  result: ({ score, over }) => ({ score, status: over ? 'over' : 'running' }),
  demo,
  sound: (before, after) => (after.lines > before.lines ? 'line' : undefined),
};
