import { describe, expect, it } from 'vitest';
import { catchBall, moveBall, type Ball } from './ball';

const ball = (patch: Partial<Ball> = {}): Ball => ({
  x: 4,
  y: 10,
  dx: 1,
  dy: -1,
  every: 1,
  phase: 0,
  ...patch,
});
const free = () => false;
const cells = (...list: [number, number][]) => {
  const set = new Set(list.map(String));
  return (x: number, y: number) => set.has(String([x, y]));
};
const path = (from: Ball, ticks: number) => {
  let next = from;
  return Array.from({ length: ticks }, () => {
    next = moveBall(next, free).ball;
    return [next.x, next.y];
  });
};

describe('moveBall', () => {
  it('flies at 45 degrees, or twice as steep', () => {
    expect(path(ball(), 2)).toEqual([
      [5, 9],
      [6, 8],
    ]);
    expect(path(ball({ every: 2 }), 4)).toEqual([
      [5, 9],
      [5, 8],
      [6, 7],
      [6, 6],
    ]);
  });

  it('goes straight first while its phase is below 0', () => {
    expect(path(ball({ every: 2, phase: -2 }), 4)).toEqual([
      [4, 9],
      [4, 8],
      [5, 7],
      [5, 6],
    ]);
  });

  it('bounces off the side walls', () => {
    expect(moveBall(ball({ x: 9 }), free).ball).toMatchObject({ x: 8, y: 9, dx: -1, dy: -1 });
    expect(moveBall(ball({ x: 0, dx: -1 }), free).ball).toMatchObject({ x: 1, y: 9, dx: 1 });
  });

  it('turns back out of a corner', () => {
    const solid = (_: number, y: number) => y < 0;
    expect(moveBall(ball({ x: 9, y: 0 }), solid).ball).toMatchObject({
      x: 8,
      y: 1,
      dx: -1,
      dy: 1,
    });
  });

  it('bounces off a cell above, beside or at the corner, and names what it hit', () => {
    const above = moveBall(ball(), cells([4, 9]));
    expect(above.hits).toEqual([[4, 9]]);
    expect(above.ball).toMatchObject({ x: 5, y: 11, dx: 1, dy: 1 });
    const beside = moveBall(ball(), cells([5, 10]));
    expect(beside.hits).toEqual([[5, 10]]);
    expect(beside.ball).toMatchObject({ x: 3, y: 9, dx: -1, dy: -1 });
    const corner = moveBall(ball(), cells([5, 9]));
    expect(corner.hits).toEqual([[5, 9]]);
    expect(corner.ball).toMatchObject({ x: 3, y: 11, dx: -1, dy: 1 });
  });

  it('stays put for a tick when it is boxed in', () => {
    const { ball: next, hits } = moveBall(ball(), () => true);
    expect(next).toMatchObject({ x: 4, y: 10 });
    expect(hits.length).toBeGreaterThan(0);
  });
});

describe('catchBall', () => {
  // the paddle covers columns 3..6, the ball comes down on it
  const down = (x: number, dx: 1 | -1 = 1) => catchBall(ball({ x, dx, dy: 1, phase: 3 }), 3);

  it('sends the ball off by where it hits: flat at the ends, steep in the middle', () => {
    expect(down(3)).toMatchObject({ dx: -1, every: 1, dy: -1, phase: 0 });
    expect(down(4)).toMatchObject({ dx: -1, every: 2, dy: -1, phase: -2 });
    expect(down(5)).toMatchObject({ dx: 1, every: 2, dy: -1, phase: -2 });
    expect(down(6)).toMatchObject({ dx: 1, every: 1, dy: -1 });
  });

  it('catches with its corner a ball coming in diagonally', () => {
    expect(down(2, 1)).toMatchObject({ dx: -1, every: 1 });
    expect(down(7, -1)).toMatchObject({ dx: 1, every: 1 });
  });

  it('sends a ball in a wall column off steeply, so that it does not come back to the same spot', () => {
    expect(catchBall(ball({ x: 0, dx: -1, dy: 1 }), 0)).toMatchObject({ every: 2, phase: -2 });
    expect(catchBall(ball({ x: 9, dy: 1 }), 6)).toMatchObject({ every: 2, phase: -2 });
  });

  it('misses a ball that is beside it', () => {
    expect(down(2, -1)).toBeNull();
    expect(down(8, -1)).toBeNull();
    expect(down(0, 1)).toBeNull();
  });

  it('works for a paddle above, too', () => {
    expect(catchBall(ball({ x: 3 }), 3)).toMatchObject({ dy: 1, dx: -1 });
  });
});
