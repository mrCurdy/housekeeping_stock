/** A — Blocks: pieces of four cells fall, a full row clears, the level is the garbage at the start. */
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
  over: boolean;
}

type Piece = BlocksState['piece'];

const spawn = (s: Sprite): Piece => ({ sprite: s, x: Math.floor((WIDTH - s.width) / 2), y: 0 });

const fits = (matrix: Matrix, { sprite: s, x, y }: Piece) => !collides(matrix, s, x, y);

/** `rows` rows at the bottom, each with at least one hole and one cell. */
function garbage(rows: number, rng: Rng): Matrix {
  return createMatrix().map((row, y) => {
    if (y < HEIGHT - rows) return row;
    const cells = row.map(() => rng.int(2) === 1);
    const hole = rng.int(WIDTH);
    cells[hole] = false;
    cells[(hole + 1 + rng.int(WIDTH - 1)) % WIDTH] = true;
    return cells;
  });
}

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

/** The piece stays where it is, full rows go and the next piece comes. */
function lock(state: BlocksState): BlocksState {
  const { sprite: landed, x, y } = state.piece;
  const { matrix, cleared } = clearLines(stamp(state.matrix, landed, x, y));
  const piece = spawn(state.next);
  return {
    ...state,
    matrix,
    piece,
    next: state.rng.pick(PIECES),
    score: state.score + POINTS[cleared]!,
    lines: state.lines + cleared,
    over: !fits(matrix, piece),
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
  variants: 1,
  // a held key must not drop the pieces that follow
  once: ['up'],
  init({ level }, rng) {
    const matrix = garbage(level - 1, rng);
    const piece = spawn(rng.pick(PIECES));
    const next = rng.pick(PIECES);
    return { rng, matrix, piece, next, score: 0, lines: 0, over: !fits(matrix, piece) };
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
