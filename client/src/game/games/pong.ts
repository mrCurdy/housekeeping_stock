/**
 * I — Ping-pong: the player's paddle below, the computer's above. Rotate serves, the ball gets
 * faster with every return. A point for each ball the computer misses, a life for each the player
 * misses; a quota of points passes the stage.
 */
import type { Button, Game } from '../engine';
import { createMatrix, HEIGHT, stamp, type Matrix } from '../matrix';
import { createRng, type Rng } from '../rng';
import { DEMO_TOP } from '../screen';
import { catchBall, DOT, moveBall, PADDLE_SPRITE, paddleAt, type Ball } from './ball';

const PADDLE_Y = HEIGHT - 1;
export const POINTS_PER_STAGE = 5;
const POINT_SCORE = 100;
/** A tick gives the ball this much energy, and one more for each return, up to double. */
const MOVE = 8;

export interface PongState {
  rng: Rng;
  level: number;
  /** The computer's row: 0, lower in the demo. */
  far: number;
  /** The paddles' left columns. */
  me: number;
  cpu: number;
  /** null = waiting for the serve. */
  ball: Ball | null;
  points: number;
  /** Returns in this rally. */
  hits: number;
  energy: number;
  serves: number;
  lost: boolean;
}

const start = (level: number, rng: Rng, far = 0): PongState => ({
  rng,
  level,
  far,
  me: 3,
  cpu: 3,
  ball: null,
  points: 0,
  hits: 0,
  energy: 0,
  serves: 0,
  lost: false,
});

const over = ({ lost, points }: PongState) => lost || points >= POINTS_PER_STAGE;

/** Where the ball waits: left or right of the paddle's middle, turn and turn about. */
const rest = ({ me, serves }: PongState): Ball => {
  const left = serves % 2 === 0;
  return { x: me + (left ? 1 : 2), y: PADDLE_Y - 1, dx: left ? -1 : 1, dy: -1, every: 2, phase: 0 };
};

/**
 * The computer goes after a ball coming its way, a column a tick at most. It sees it late and
 * dawdles, less so at a higher level; in a long rally it tires, so that every rally ends.
 */
function computer({ rng, level, far, cpu, ball, hits }: PongState): number {
  if (!ball || ball.dy > 0 || ball.y - far > 6 + Math.floor(level / 3)) return cpu;
  if (rng.next() >= 0.5 + level * 0.02 - Math.max(0, hits - 10) * 0.02) return cpu;
  if (ball.x < cpu + 1) return paddleAt(cpu - 1);
  return ball.x > cpu + 2 ? paddleAt(cpu + 1) : cpu;
}

/** The ball moves a cell. */
function fly(state: PongState): PongState {
  let { ball, hits } = state;
  if (!ball) return state;
  const near = ball.dy > 0;
  if (ball.y === (near ? PADDLE_Y - 1 : state.far + 1)) {
    const back = catchBall(ball, near ? state.me : state.cpu);
    if (!back) {
      if (near) return { ...state, ball: { ...ball, y: PADDLE_Y }, lost: true };
      return { ...state, ball: null, points: state.points + 1, hits: 0, energy: 0 };
    }
    ball = back;
    hits += 1;
  }
  return { ...state, ball: moveBall(ball, () => false).ball, hits };
}

function step(state: PongState): PongState {
  if (over(state) || !state.ball) return state;
  const energy = state.energy + MOVE + Math.min(state.hits, MOVE);
  let next: PongState = { ...state, cpu: computer(state), energy };
  while (next.energy >= MOVE && next.ball && !next.lost) {
    next = fly({ ...next, energy: next.energy - MOVE });
  }
  return next;
}

function input(state: PongState, button: Button): PongState {
  if (over(state)) return state;
  if (button === 'rotate') {
    return state.ball ? state : { ...state, ball: rest(state), serves: state.serves + 1 };
  }
  if (button !== 'left' && button !== 'right') return state;
  const me = paddleAt(state.me + (button === 'left' ? -1 : 1));
  return me === state.me ? state : { ...state, me };
}

function view(state: PongState): { matrix: Matrix } {
  const ball = state.ball ?? rest(state);
  const theirs = stamp(createMatrix(), PADDLE_SPRITE, state.cpu, state.far);
  const both = stamp(theirs, PADDLE_SPRITE, state.me, PADDLE_Y);
  return { matrix: stamp(both, DOT, ball.x, ball.y) };
}

// The demo: a short table played by the rules above, the player's paddle under the ball
const DEMO_LAP = 40;

function demo(frame: number): Matrix {
  let state = input(start(8, createRng(0), DEMO_TOP), 'rotate');
  for (let at = 0; at < frame % DEMO_LAP; at++) {
    if (!state.ball) state = input(state, 'rotate');
    state = step({ ...state, me: paddleAt(state.ball!.x - 1) });
  }
  return view(state).matrix;
}

export const pong: Game<PongState> = {
  id: 'I',
  variants: 1,
  init: ({ level }, rng) => start(level, rng),
  input,
  step,
  view,
  result: (state) => ({
    score: state.points * POINT_SCORE,
    status: state.lost ? 'lost' : state.points >= POINTS_PER_STAGE ? 'cleared' : 'running',
  }),
  demo,
  sound(before, after) {
    if (after.lost && !before.lost) return 'crash';
    if (after.points > before.points) return 'line';
    if (after.serves > before.serves) return 'fire';
    return after.hits > before.hits ? 'eat' : undefined;
  },
};
