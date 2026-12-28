import { describe, expect, it } from 'vitest';
import { flowBoxes, flows, spring, type Box } from './morph';

const box = (x: number, y: number, w: number, h: number): Box => ({ x, y, w, h });
const area = (b: Box) => b.w * b.h;
const inside = (a: Box, b: Box) =>
  a.x >= b.x - 0.01 &&
  a.y >= b.y - 0.01 &&
  a.x + a.w <= b.x + b.w + 0.01 &&
  a.y + a.h <= b.y + b.h + 0.01;

describe('flows (#152)', () => {
  const one = [box(0, 0, 800, 400)];
  const three = [box(0, 0, 250, 300), box(275, 0, 250, 300), box(550, 0, 250, 300)];

  it('the same number of cards: each flows into the one at its place, whatever the DOM order', () => {
    const got = flows([three[2]!, three[0]!], [box(0, 50, 100, 100), box(500, 50, 100, 100)]);
    expect(got.map((f) => [f.from.x, f.to.x])).toEqual([
      [0, 0],
      [550, 500],
    ]);
  });

  it('more cards: one divides, its parts start side by side inside it', () => {
    const got = flows(one, three);
    const parts = got.filter((f) => f.to.w > 0);
    expect(parts.map((f) => f.to)).toEqual(three);
    for (const f of parts) expect(inside(f.from, one[0]!)).toBe(true);
    expect(parts.reduce((sum, f) => sum + area(f.from), 0)).toBeGreaterThanOrEqual(area(one[0]!));
    // The nucleus: the whole card, gone at the end
    expect(got.filter((f) => f.to.w === 0).map((f) => f.from)).toEqual(one);
  });

  it('fewer cards: several merge into one, dividing played backwards', () => {
    const back = flows(three, one).map((f) => ({ from: f.to, to: f.from }));
    expect(back).toEqual(flows(one, three).map(({ from, to }) => ({ from, to })));
  });

  it('every card takes part when neither number divides the other', () => {
    const five = [0, 1, 2, 3, 4].map((i) => box(i * 100, 0, 80, 80));
    const got = flows(three, five).filter((f) => f.to.w > 0);
    expect(new Set(got.map((f) => f.fromIndex)).size).toBe(3);
    expect(new Set(got.map((f) => f.toIndex)).size).toBe(5);
  });

  it('no card on one side: the others grow from, or shrink to, their own centre', () => {
    expect(flows([], one)[0]!.from).toEqual(box(400, 200, 0, 0));
    expect(flows(one, [])[0]!.to).toEqual(box(400, 200, 0, 0));
    expect(flows([], [])).toEqual([]);
  });
});

describe('flowBoxes (#152)', () => {
  const from = box(0, 0, 100, 100);
  const to = box(300, 0, 100, 100);

  it('starts and ends exactly at the two cards', () => {
    const got = flowBoxes(from, to);
    expect(got[0]).toEqual(from);
    expect(got.at(-1)).toEqual(to);
  });

  it('stretches on the way and springs past the end', () => {
    const got = flowBoxes(from, to);
    expect(Math.max(...got.map((b) => b.w))).toBeGreaterThan(130);
    expect(Math.max(...got.map((b) => b.x))).toBeGreaterThan(300);
    expect(got.every((b) => b.w >= 0 && b.h >= 0)).toBe(true);
  });

  it('calm (phone): no stretch and no overshoot', () => {
    const got = flowBoxes(from, to, { calm: true });
    for (const b of got) expect(b.w).toBeCloseTo(100);
    expect(Math.max(...got.map((b) => b.x))).toBeLessThanOrEqual(300);
  });

  it('spring goes from 0 to 1', () => {
    expect(spring(0)).toBe(0);
    expect(spring(1)).toBe(1);
  });
});
