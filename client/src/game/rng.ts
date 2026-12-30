/** A seeded generator (mulberry32), so that games can be replayed in tests. */
export interface Rng {
  /** 0 ≤ n < 1 */
  next(): number;
  /** An integer, 0 ≤ n < max. */
  int(max: number): number;
  pick<T>(list: readonly T[]): T;
}

export function createRng(seed: number): Rng {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const int = (max: number) => Math.floor(next() * max);
  return { next, int, pick: <T>(list: readonly T[]) => list[int(list.length)] as T };
}
