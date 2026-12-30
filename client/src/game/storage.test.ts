import { describe, expect, it } from 'vitest';
import { STORAGE_KEY, defaultSaved, loadSaved, storeSaved } from './storage';

const memory = (value: string | null = null) => {
  const map = new Map<string, string>();
  if (value !== null) map.set(STORAGE_KEY, value);
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, v: string) => void map.set(key, v),
  };
};

describe('storage', () => {
  it('starts with speed 1, level 1, sound off and no records', () => {
    expect(STORAGE_KEY).toBe('fomka.brickgame');
    expect(loadSaved(memory())).toEqual({ speed: 1, level: 1, sound: false, records: {} });
  });

  it('round-trips', () => {
    const store = memory();
    const saved = { speed: 7, level: 15, sound: true, records: { A: 1500 } };
    storeSaved(saved, store);
    expect(loadSaved(store)).toEqual(saved);
  });

  it.each(['{oops', 'null', '5', '"x"', '[1]'])('ignores broken data %s', (raw) => {
    expect(loadSaved(memory(raw))).toEqual(defaultSaved());
  });

  it('keeps the good fields and drops the bad ones', () => {
    const raw = JSON.stringify({
      speed: 99,
      level: 3,
      sound: 'yes',
      records: { A: 10, B: -1, C: 'x', D: 1.5, E: null },
    });
    expect(loadSaved(memory(raw))).toEqual({
      speed: 1,
      level: 3,
      sound: false,
      records: { A: 10 },
    });
  });

  it('survives a storage that throws', () => {
    const broken = {
      getItem: () => {
        throw new Error('denied');
      },
      setItem: () => {
        throw new Error('full');
      },
    };
    expect(loadSaved(broken)).toEqual(defaultSaved());
    expect(() => storeSaved(defaultSaved(), broken)).not.toThrow();
  });
});
