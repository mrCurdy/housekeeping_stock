import { describe, expect, it } from 'vitest';
import { boxAt, edgeScroll, edgeStep, pageBox, placement, rowMid } from './dragScroll';

describe('edgeStep', () => {
  it('is 0 away from the edge, at the edge and past the edge zone', () => {
    expect(edgeStep(100, 64, 12)).toBe(0);
    expect(edgeStep(64, 64, 12)).toBe(0);
    expect(edgeStep(63, 64, 12)).toBeGreaterThan(0);
  });

  it('grows smoothly (proportionally) towards the edge, capped at maxStep', () => {
    const far = edgeStep(48, 48, 16);
    const mid = edgeStep(24, 48, 16);
    const near = edgeStep(1, 48, 16);
    expect(far).toBe(0);
    expect(mid).toBe(8);
    expect(near).toBe(16);
    expect(edgeStep(0, 48, 16)).toBe(16);
    expect(edgeStep(-20, 48, 16)).toBe(16);
    expect(edgeStep(40, 48, 16)).toBeLessThan(mid);
  });

  it('flat mode gives maxStep anywhere inside the edge zone and 0 outside', () => {
    expect(edgeStep(63, 64, 12, true)).toBe(12);
    expect(edgeStep(1, 64, 12, true)).toBe(12);
    expect(edgeStep(0, 64, 12, true)).toBe(12);
    expect(edgeStep(64, 64, 12, true)).toBe(0);
    expect(edgeStep(100, 64, 12, true)).toBe(0);
  });
});

describe('edgeScroll', () => {
  it('does not scroll in the middle of the viewport', () => {
    expect(edgeScroll(400, 800, 64, 12, true)).toBe(0);
    expect(edgeScroll(400, 800, 64, 12)).toBe(0);
  });

  it('scrolls up near the top and down near the bottom', () => {
    expect(edgeScroll(10, 800, 64, 12, true)).toBe(-12);
    expect(edgeScroll(790, 800, 64, 12, true)).toBe(12);
    expect(edgeScroll(10, 800, 64, 16)).toBeLessThan(0);
    expect(edgeScroll(790, 800, 64, 16)).toBeGreaterThan(0);
  });

  it('treats the edge boundaries as outside the zone', () => {
    expect(edgeScroll(64, 800, 64, 12, true)).toBe(0);
    expect(edgeScroll(63, 800, 64, 12, true)).toBe(-12);
    expect(edgeScroll(800 - 64, 800, 64, 12, true)).toBe(0);
    expect(edgeScroll(800 - 63, 800, 64, 12, true)).toBe(12);
  });
});

describe('pageBox', () => {
  it('adds the page scroll to the rect', () => {
    const r = { top: 10, left: 20, bottom: 30, right: 40 };
    expect(pageBox(r, 5, 100)).toEqual({ top: 110, left: 25, bottom: 130, right: 45 });
  });
});

describe('rowMid', () => {
  it('is the row midpoint in page coordinates', () => {
    expect(rowMid({ top: 10, height: 40 }, 100)).toBe(130);
  });
});

describe('boxAt', () => {
  const boxes = [
    null,
    { top: 100, left: 0, bottom: 200, right: 50 },
    { top: 200, left: 0, bottom: 300, right: 50 },
  ];

  it('finds the box containing the point, edges inclusive', () => {
    expect(boxAt(boxes, 25, 150)).toBe(1);
    expect(boxAt(boxes, 0, 100)).toBe(1);
    expect(boxAt(boxes, 50, 200)).toBe(1);
    expect(boxAt(boxes, 50, 201)).toBe(2); // first box ended, second row starts where it ended
  });

  it('returns -1 between or outside boxes', () => {
    expect(boxAt(boxes, 60, 150)).toBe(-1);
    expect(boxAt(boxes, 25, 50)).toBe(-1);
    expect(boxAt([], 25, 150)).toBe(-1);
  });
});

describe('placement', () => {
  const mids = [50, 150, 250];

  it('counts how many other rows the dragged row has passed', () => {
    expect(placement(mids, 30, 1)).toBe(0); // dragged up above the first row
    expect(placement(mids, 150, 1)).toBe(1); // not moved: its own place
    expect(placement(mids, 270, 1)).toBe(2); // dragged below the last row
  });

  it('does not count a midpoint equal to the centre (strictly above only)', () => {
    expect(placement(mids, 50, 2)).toBe(0);
    expect(placement(mids, 51, 2)).toBe(1);
  });

  it('counts every row when skip is omitted and handles empty lists', () => {
    expect(placement(mids, 200)).toBe(2);
    expect(placement([], 200, 0)).toBe(0);
  });
});
