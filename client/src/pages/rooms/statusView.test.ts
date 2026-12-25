import { describe, expect, it } from 'vitest';
import type { StockData } from '@app/shared';
import { stockFixture } from '@/test/fixtures';
import { statusUnits, type StatusQuery } from './statusView';

const entry = (status: string) => ({ status, by: 'Ann', at: '2026-01-01T00:00:00.000Z' });

const data = (unitStatus: StockData['unitStatus'], extra: Partial<StockData> = {}) =>
  stockFixture({
    rooms: [
      { id: 'r10', number: '10' },
      { id: 'r2', number: '2' },
      { id: 'r101', number: '101' },
    ],
    roomUnits: [
      { id: 'bed', name: 'Bed', group: 'main' },
      { id: 'door', name: 'Door', group: 'main' },
      { id: 'tap', name: 'Tap', group: 'bath' },
    ],
    roomUnitGroups: [
      { id: 'main', name: 'Room' },
      { id: 'bath', name: 'Bathroom' },
    ],
    unitStatus,
    ...extra,
  });

const view = (patch: Partial<StatusQuery> = {}): StatusQuery => ({
  sort: 'status',
  group: null,
  showGreen: false,
  ...patch,
});

const shown = (d: StockData, v: StatusQuery = view()) =>
  statusUnits(d, v).map((u) => [u.unit.id, u.rooms.map((r) => r.number)]);

describe('statusUnits', () => {
  it('units with no non-green room are hidden', () => {
    expect(shown(data({ r2: { door: entry('fix'), bed: entry('ok') } }))).toEqual([
      ['door', ['2']],
    ]);
    expect(shown(data({}))).toEqual([]);
  });

  it('green rooms never listed', () => {
    const d = data({ r2: { bed: entry('ok') }, r10: { bed: entry('attention') } });
    expect(shown(d)).toEqual([['bed', ['10']]]);
  });

  it('showGreen on keeps green rooms per unit; off drops them', () => {
    const d = data({ r2: { bed: entry('ok') }, r10: { door: entry('fix') } });
    expect(shown(d)).toEqual([['door', ['10']]]);
    const all = ['2', '10', '101'];
    // green rooms rank last under "status" and don't count under "count"
    for (const sort of ['status', 'count'] as const) {
      expect(shown(d, view({ sort, showGreen: true }))).toEqual([
        ['door', all],
        ['bed', all],
        ['tap', all],
      ]);
    }
  });

  it('rows sorted by room number', () => {
    const red = { bed: entry('fix') };
    expect(shown(data({ r101: red, r10: red, r2: red }))).toEqual([['bed', ['2', '10', '101']]]);
  });

  it('sort by status: red before yellow', () => {
    const d = data({ r2: { bed: entry('attention'), door: entry('fix') } });
    expect(shown(d).map(([id]) => id)).toEqual(['door', 'bed']);
  });

  it('sort by status: red, then other colours, then yellow; ties by unit order', () => {
    const d = data(
      { r2: { bed: entry('y'), door: entry('b'), tap: entry('r') }, r10: { bed: entry('y') } },
      {
        roomStatuses: [
          { id: 'g', name: 'G', color: 'green' },
          { id: 'y', name: 'Y', color: 'yellow' },
          { id: 'r', name: 'R', color: 'red' },
          { id: 'b', name: 'B', color: 'blue' },
        ],
      },
    );
    expect(shown(d).map(([id]) => id)).toEqual(['tap', 'door', 'bed']);
  });

  it('sort by number of rooms: most first', () => {
    const d = data({
      r2: { bed: entry('fix'), door: entry('attention') },
      r10: { door: entry('attention'), tap: entry('fix') },
    });
    expect(shown(d, view({ sort: 'count' })).map(([id]) => id)).toEqual(['door', 'bed', 'tap']);
  });

  it("group filter keeps only that group's units", () => {
    const d = data({ r2: { bed: entry('fix'), tap: entry('fix') } });
    expect(shown(d, view({ group: 'bath' })).map(([id]) => id)).toEqual(['tap']);
    expect(shown(d, view({ group: 'main' })).map(([id]) => id)).toEqual(['bed']);
  });
});
