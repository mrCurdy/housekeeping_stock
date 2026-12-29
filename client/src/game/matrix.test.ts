import { describe, expect, it } from 'vitest';
import { HEIGHT, WIDTH, clearLines, collides, createMatrix, rotate, sprite, stamp } from './matrix';

const lit = (m: ReturnType<typeof createMatrix>) =>
  m.flatMap((row, y) => row.flatMap((on, x) => (on ? [`${x},${y}`] : [])));

describe('matrix', () => {
  it('is 10 wide, 20 high and empty', () => {
    const m = createMatrix();
    expect([WIDTH, HEIGHT]).toEqual([10, 20]);
    expect(m).toHaveLength(20);
    expect(m.every((row) => row.length === 10 && row.every((on) => !on))).toBe(true);
  });

  it('reads a sprite from rows and rotates it clockwise', () => {
    const l = sprite(['#.', '#.', '##']);
    expect(l).toMatchObject({ width: 2, height: 3 });
    const turned = rotate(l);
    expect(turned).toEqual(sprite(['###', '#..']));
    expect(rotate(rotate(rotate(turned)))).toEqual(l);
  });

  it('collides with walls, the floor and lit cells, not with the space above', () => {
    const dot = sprite(['##']);
    const m = stamp(createMatrix(), sprite(['#']), 5, 10);
    expect(collides(m, dot, 0, 0)).toBe(false);
    expect(collides(m, dot, -1, 0)).toBe(true);
    expect(collides(m, dot, 9, 0)).toBe(true);
    expect(collides(m, dot, 0, 19)).toBe(false);
    expect(collides(m, dot, 0, 20)).toBe(true);
    expect(collides(m, dot, 4, 10)).toBe(true);
    expect(collides(m, dot, 6, 10)).toBe(false);
    expect(collides(m, dot, 0, -1)).toBe(false);
  });

  it('stamps a copy and clips what is outside', () => {
    const empty = createMatrix();
    const m = stamp(empty, sprite(['##', '##']), 9, -1);
    expect(lit(m)).toEqual(['9,0']);
    expect(lit(empty)).toEqual([]);
  });

  it('clears full lines and drops the rest down', () => {
    const full = sprite(['##########']);
    let m = stamp(createMatrix(), full, 0, 19);
    m = stamp(m, full, 0, 17);
    m = stamp(m, sprite(['#']), 2, 18);
    m = stamp(m, sprite(['#']), 3, 16);
    const result = clearLines(m);
    expect(result.cleared).toBe(2);
    expect(result.matrix).toHaveLength(20);
    expect(lit(result.matrix)).toEqual(['3,18', '2,19']);
  });
});
