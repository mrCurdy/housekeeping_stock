/**
 * The ball of H (Breakout) and I (Ping-pong), in cells: it always moves a row a time and a column
 * every `every` rows, so it never flies level or straight up. Paddles lie in a row of their own.
 */
import { sprite, WIDTH } from '../matrix';

export interface Ball {
  x: number;
  y: number;
  dx: -1 | 1;
  dy: -1 | 1;
  /** 1 = 45 degrees, 2 = twice as steep. */
  every: 1 | 2;
  /** Moves since the last bounce off a paddle; below 0 it still flies straight up (or down). */
  phase: number;
}

export const PADDLE = 4;
export const PADDLE_SPRITE = sprite(['#'.repeat(PADDLE)]);
export const DOT = sprite(['#']);

const flip = (d: -1 | 1): -1 | 1 => (d === 1 ? -1 : 1);
const sideways = ({ phase, every, dx }: Ball) => (phase >= 0 && phase % every === 0 ? dx : 0);

/** A column for a paddle's left end, kept inside the walls. */
export const paddleAt = (x: number): number => Math.max(0, Math.min(WIDTH - PADDLE, x));

/**
 * One move. The side walls and whatever `solid` names turn the ball back: a cell beside it, ahead
 * of it, or else at the corner. `hits` = the cells it struck. Boxed in, it stays for a move.
 */
export function moveBall(
  ball: Ball,
  solid: (x: number, y: number) => boolean,
): { ball: Ball; hits: [number, number][] } {
  const { x, y } = ball;
  const blocked = (cx: number, cy: number) => cx < 0 || cx >= WIDTH || solid(cx, cy);
  const hits: [number, number][] = [];
  const strikes = (cx: number, cy: number) => {
    if (!blocked(cx, cy)) return false;
    hits.push([cx, cy]);
    return true;
  };
  const next = { ...ball };
  const step = sideways(ball);
  const beside = step !== 0 && strikes(x + step, y);
  if (beside) next.dx = flip(ball.dx);
  const ahead = strikes(x, y + ball.dy);
  if (ahead) next.dy = flip(ball.dy);
  if (!beside && !ahead && step !== 0 && strikes(x + step, y + ball.dy)) {
    next.dx = flip(ball.dx);
    next.dy = flip(ball.dy);
  }
  const tx = x + sideways(next);
  const ty = y + next.dy;
  if (!blocked(tx, ty)) {
    next.x = tx;
    next.y = ty;
    next.phase += 1;
  }
  return { ball: next, hits };
}

/**
 * The ball in the row next to a paddle and heading for it: the bounce, or null for a miss. Where it
 * lands decides the angle: the ends send it off at 45 degrees, the middle straight for two rows and
 * then steeply. That start matters: from a paddle to the ceiling and back is an even number of rows,
 * so without it the ball would stay on the squares of one colour and never reach some bricks.
 * In a wall column the bounce is always the steep one: at 45 degrees the ball would come back to
 * the same spot for ever.
 */
export function catchBall(ball: Ball, paddle: number): Ball | null {
  const covers = (x: number) => x >= paddle && x < paddle + PADDLE;
  let ahead = ball.x + sideways(ball);
  if (ahead < 0 || ahead >= WIDTH) ahead = ball.x - ball.dx;
  const x = covers(ball.x) ? ball.x : covers(ahead) ? ahead : null;
  if (x === null) return null;
  const at = x - paddle;
  const end = (at === 0 || at === PADDLE - 1) && x > 0 && x < WIDTH - 1;
  return {
    ...ball,
    dx: at < PADDLE / 2 ? -1 : 1,
    dy: flip(ball.dy),
    every: end ? 1 : 2,
    phase: end ? 0 : -2,
  };
}
