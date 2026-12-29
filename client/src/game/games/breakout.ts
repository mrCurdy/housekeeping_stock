/**
 * H — Breakout: a paddle keeps the ball up against a wall of bricks. Rotate launches, a missed ball
 * costs a life, a wall broken whole passes the stage.
 */
import type { Button, Game } from '../engine';
import { createMatrix, HEIGHT, stamp, type Matrix } from '../matrix';
import { DEMO_TOP } from '../screen';
import { catchBall, DOT, moveBall, PADDLE_SPRITE, paddleAt, type Ball } from './ball';

const PADDLE_Y = HEIGHT - 1;
/** The row of the wall's top: the ball can get behind it. */
const WALL_TOP = 2;
const BRICK_POINTS = 10;

export interface BreakoutState {
  /** The ceiling's row: 0, lower in the demo. */
  top: number;
  bricks: Matrix;
  /** The paddle's left column. */
  paddle: number;
  /** null = waiting on the paddle for Rotate. */
  ball: Ball | null;
  broken: number;
  /** Launches and returns, for the sound. */
  shots: number;
  lost: boolean;
}

/** 3 rows at level 1, up to 7. */
const wallRows = (level: number) => 3 + Math.floor((level - 1) / 3);

const wall = (from: number, rows: number): Matrix =>
  createMatrix().map((row, y) => row.map(() => y >= from && y < from + rows));

const start = (bricks: Matrix, top = 0): BreakoutState => ({
  top,
  bricks,
  paddle: 3,
  ball: null,
  broken: 0,
  shots: 0,
  lost: false,
});

const standing = ({ bricks }: BreakoutState) => bricks.some((row) => row.some(Boolean));
const over = (state: BreakoutState) => state.lost || !standing(state);

/** Where the ball waits: left or right of the paddle's middle, turn and turn about. */
const rest = ({ paddle, shots }: BreakoutState): Ball => {
  const left = shots % 2 === 0;
  return {
    x: paddle + (left ? 1 : 2),
    y: PADDLE_Y - 1,
    dx: left ? -1 : 1,
    dy: -1,
    every: 2,
    phase: 0,
  };
};

function input(state: BreakoutState, button: Button): BreakoutState {
  if (over(state)) return state;
  if (button === 'rotate') {
    return state.ball ? state : { ...state, ball: rest(state), shots: state.shots + 1 };
  }
  if (button !== 'left' && button !== 'right') return state;
  const paddle = paddleAt(state.paddle + (button === 'left' ? -1 : 1));
  return paddle === state.paddle ? state : { ...state, paddle };
}

function step(state: BreakoutState): BreakoutState {
  let { ball, shots } = state;
  if (over(state) || !ball) return state;
  if (ball.dy > 0 && ball.y === PADDLE_Y - 1) {
    const back = catchBall(ball, state.paddle);
    if (!back) return { ...state, ball: { ...ball, y: PADDLE_Y }, lost: true };
    ball = back;
    shots += 1;
  }
  const moved = moveBall(ball, (x, y) => y < state.top || state.bricks[y]?.[x] === true);
  let { bricks, broken } = state;
  for (const [x, y] of moved.hits) {
    if (!bricks[y]?.[x]) continue;
    bricks = bricks.map((row, at) => (at === y ? row.map((c, i) => c && i !== x) : row));
    broken += 1;
  }
  return { ...state, ball: moved.ball, bricks, broken, shots };
}

function view(state: BreakoutState): { matrix: Matrix } {
  const ball = state.ball ?? rest(state);
  const matrix = stamp(state.bricks, PADDLE_SPRITE, state.paddle, PADDLE_Y);
  return { matrix: stamp(matrix, DOT, ball.x, ball.y) };
}

// The demo: a small wall played by the rules above, the paddle under the ball
const DEMO_LAP = 40;

function demo(frame: number): Matrix {
  let state = input(start(wall(DEMO_TOP, 2), DEMO_TOP), 'rotate');
  for (let at = 0; at < frame % DEMO_LAP; at++) {
    state = step({ ...state, paddle: paddleAt(state.ball!.x - 1) });
  }
  return view(state).matrix;
}

export const breakout: Game<BreakoutState> = {
  id: 'H',
  variants: 1,
  init: ({ level }) => start(wall(WALL_TOP, wallRows(level))),
  input,
  step,
  view,
  result: (state) => ({
    score: state.broken * BRICK_POINTS,
    status: state.lost ? 'lost' : standing(state) ? 'running' : 'cleared',
  }),
  demo,
  sound(before, after) {
    if (after.lost && !before.lost) return 'crash';
    if (standing(before) && !standing(after)) return 'line';
    if (after.broken > before.broken) return 'eat';
    return after.shots > before.shots ? 'fire' : undefined;
  },
};
