import { describe, expect, it } from 'vitest';
import { createRng } from './rng';

const take = (seed: number) => {
  const rng = createRng(seed);
  return Array.from({ length: 20 }, () => rng.int(7));
};

describe('rng', () => {
  it('repeats for the same seed and differs for another', () => {
    expect(take(1)).toEqual(take(1));
    expect(take(1)).not.toEqual(take(2));
  });

  it('stays in range and picks from a list', () => {
    const rng = createRng(5);
    for (let i = 0; i < 200; i++) {
      const n = rng.next();
      expect(n >= 0 && n < 1).toBe(true);
      expect(['a', 'b']).toContain(rng.pick(['a', 'b']));
    }
  });
});
