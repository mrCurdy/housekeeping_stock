import { addDays, emptyStockData, formatDate, type StockData } from '@app/shared';
import { mockApi } from './fetch';

/** Local dates around today (the pages open on today). */
export const today = formatDate(new Date());
export const yesterday = formatDate(addDays(new Date(), -1));

/**
 * A small dataset for page tests: two items counted yesterday (Towels 10, Sheets 4, and
 * Sheets has a manual total of 7 today), three checklist tasks and yesterday's shift note.
 * `extra` replaces whole top-level keys.
 */
export function stockFixture(extra: Partial<StockData> = {}): StockData {
  return {
    ...emptyStockData(),
    items: [
      { id: 'towels', name: 'Towels', multipliers: {} },
      { id: 'sheets', name: 'Sheets', multipliers: {} },
    ],
    records: {
      towels: { [yesterday]: { m: 10 } },
      sheets: { [yesterday]: { m: 4 }, [today]: { m: 7 } },
    },
    tasks: [
      { id: 'a', name: 'Beds', description: '' },
      { id: 'b', name: 'Bins', description: '' },
      { id: 'c', name: 'Mop', description: '' },
    ],
    notes: { [yesterday]: 'Lift is broken' },
    ...extra,
  };
}

type Route = Parameters<typeof mockApi>[0];

/** Options for `mockPageApi`: the responses of the routes every page test shares. */
export interface PageApiOptions {
  /** `/auth/me` role (default `admin`). */
  role?: string;
  member?: { id: string; name: string; look?: object };
  /** `/data` body (default `stockFixture()`). */
  data?: StockData;
  /** `/data?full=1` body (default `data`). */
  full?: StockData;
  /** `POST /restore` body (default `data`). */
  restore?: StockData;
  /** Answer `/auth/qr` GET `{ active: false }` and POST a token (default true). */
  qr?: boolean;
  /** Other routes; checked first, so it can also override the defaults above. */
  route?: Route;
}

/**
 * Fake API for page tests: `/auth/me`, `/data`, `/data?full=1`, `/auth/qr` and `POST /restore`,
 * with `route` answering anything else (or overriding any of them).
 */
export function mockPageApi({
  role = 'admin',
  member,
  data = stockFixture(),
  full = data,
  restore = data,
  qr = true,
  route,
}: PageApiOptions = {}) {
  return mockApi((method, path, body) => {
    const custom = route?.(method, path, body);
    if (custom) return custom;
    if (path === '/auth/me') return { status: 200, body: member ? { role, member } : { role } };
    if (path === '/data') return { status: 200, body: data };
    if (path === '/data?full=1') return { status: 200, body: full };
    if (path === '/auth/qr' && qr && method === 'GET') {
      return { status: 200, body: { active: false } };
    }
    if (path === '/auth/qr' && qr && method === 'POST') {
      return { status: 201, body: { token: 'tok', createdAt: '2026-10-17T08:00:00.000Z' } };
    }
    if (path === '/restore' && method === 'POST') return { status: 200, body: restore };
    return undefined;
  });
}

/**
 * Fakes the API for a whole-app test: `/auth/me` answers `role`, `/data` answers `data`,
 * `route` answers the rest (undefined = `200 {}`). `member` makes it a member session (My day).
 * Returns the fetch mock.
 */
export function mockApp(
  role: string,
  data: StockData = stockFixture(),
  route?: Route,
  member?: { id: string; name: string; look?: object },
) {
  return mockApi((method, path, body) => {
    if (path === '/auth/me') return { status: 200, body: member ? { role, member } : { role } };
    if (path === '/data') return { status: 200, body: data };
    return route?.(method, path, body) ?? { status: 200, body: {} };
  });
}
