import { describe, expect, it } from 'vitest';
import { normalizeStockData } from './schemas';
import { emptyStockData } from './types';

describe('normalizeStockData settings', () => {
  it('#182: drops settings that equal the defaults, keeps the others', () => {
    const data = normalizeStockData({
      ...emptyStockData(),
      settings: { saluteText: ' Tubli! ', cleanGreenDays: 15, cleanYellowDays: 20 },
    });
    expect(data.settings).toEqual({ cleanYellowDays: 20 });
  });
});
