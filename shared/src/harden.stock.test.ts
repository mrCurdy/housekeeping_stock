import { describe, expect, it } from 'vitest';
import { createStockMath, type StockState } from './stock';

const state = (patch: Partial<StockState>): StockState => ({
  items: [{ id: 'i', name: 'Soap', multipliers: {} }],
  groups: [],
  records: {},
  groupRecords: {},
  counts: {},
  ...patch,
});
const math = (patch: Partial<StockState>) =>
  createStockMath(state(patch), { minDateStr: '2026-03-01' });

describe('stock math with decimal quantities', () => {
  it.fails('#183: count 10.3 minus 0.2 the next day is 10.1', () => {
    const m = math({ records: { i: { '2026-03-01': { m: 10.3 }, '2026-03-02': { mc: 0.2 } } } });
    expect(m.calculateTotal('i', '2026-03-02')).toBe(10.1);
  });

  it.fails('#183: room counts 0.1 + 0.2 sum to 0.3', () => {
    const m = math({ counts: { '2026-03-01': { a: { i: 0.1 }, b: { i: 0.2 } } } });
    expect(m.calculateTotal('i', '2026-03-01')).toBe(0.3);
  });

  it.fails('#183: 3 departures × 0.1 consume 0.3', () => {
    const item = { id: 'i', name: 'Soap', multipliers: { g: 0.1 } };
    const m = math({
      items: [item],
      groups: [{ id: 'g', name: 'DOUBLE' }],
      groupRecords: { g: { '2026-03-01': { d: 3 } } },
    });
    expect(m.autoConsumption(item, '2026-03-01')).toBe(0.3);
  });
});
