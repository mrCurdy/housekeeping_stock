import { emptyStockData, type StockData } from '@app/shared';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mockPageApi, stockFixture } from '@/test/fixtures';

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  vi.stubGlobal('matchMedia', () => ({
    matches: false,
    addEventListener() {},
    removeEventListener() {},
  }));
  Element.prototype.scrollTo ??= () => {};
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  vi.resetModules(); // the router reads the URL when App is imported
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const member = { id: 'm1', name: 'Anna' };
type Route = NonNullable<NonNullable<Parameters<typeof mockPageApi>[0]>['route']>;
/** `mockApp` answers `200 {}` by default, which is not guide data. */
const withGuides =
  (route?: Route): Route =>
  (m, p, b) =>
    route?.(m, p, b) ??
    (p === '/guides' ? { status: 200, body: { guides: [], topics: [] } } : undefined);
const SLOW = { timeout: 8000 };

async function open(
  role: string,
  path: string,
  opts: {
    data?: StockData;
    route?: NonNullable<Parameters<typeof mockPageApi>[0]>['route'];
    member?: typeof member;
    /** `/data` never answers. */
    hang?: boolean;
  } = {},
) {
  window.history.replaceState(null, '', path);
  const fetch = mockPageApi({
    role,
    data: opts.data ?? stockFixture(),
    route: withGuides(opts.route),
    member: opts.member,
  });
  if (opts.hang) {
    vi.stubGlobal('fetch', (url: string, init?: RequestInit) =>
      url === '/api/data' ? new Promise<Response>(() => {}) : fetch(url, init),
    );
  }
  const { default: App } = await import('./App');
  render(<App />);
  await screen.findAllByRole('button', { name: 'Fomka: show a cat' }, SLOW);
  return fetch;
}

const at = (path: string) => waitFor(() => expect(window.location.pathname).toBe(path), SLOW);
/** The page is drawn: its `h1` (in the header on desktop) says something. */
const heading = () =>
  waitFor(
    () => expect(screen.getAllByRole('heading', { level: 1 })[0]!.textContent).not.toBe(''),
    SLOW,
  );

const down: NonNullable<Parameters<typeof mockPageApi>[0]>['route'] = (_m, path) =>
  path === '/data'
    ? { status: 500, body: { error: { code: 'INTERNAL', message: 'x' } } }
    : undefined;

describe('redirects, tabs included', () => {
  it.each([
    ['reception', '/team/schedule', '/checklist'],
    ['reception', '/rooms/inspection', '/checklist'],
    ['reception', '/guides/g1', '/checklist'],
    ['housekeeper', '/team/profiles', '/counter'],
    ['housekeeper', '/my-day', '/counter'],
    ['admin', '/my-day', '/stock'],
  ])('%s opening %s is sent to %s', async (role, path, home) => {
    await open(role, path);
    await at(home);
  });

  it.each(['/settings', '/team', '/rooms/inspection', '/stock', '/checklist'])(
    'a member opening %s is sent to My day',
    async (path) => {
      await open('housekeeper', path, { member });
      await at('/my-day');
    },
  );

  it.each(['/Settings', '/Team', '/Stock', '/%53ettings'])(
    '#225: a housekeeper opening %s is sent home too',
    async (path) => {
      await open('housekeeper', path);
      await at('/counter');
    },
  );

  it.each(['admin', 'housekeeper', 'reception'])(
    '%s gets NotFound for an unknown route',
    async (r) => {
      await open(r, '/nope');
      expect(await screen.findByRole('link', { name: /home|start|back/i }, SLOW)).toBeTruthy();
    },
  );
});

const ADMIN_PAGES = [
  '/stock',
  '/counter',
  '/checklist',
  '/guides',
  '/rooms',
  '/cleaning',
  '/team',
  '/settings',
];

describe('loading, error and empty states', () => {
  it.each(ADMIN_PAGES.filter((p) => p !== '/settings' && p !== '/guides'))(
    '%s says the data did not load, and a later refresh recovers',
    async (path) => {
      let ok = false;
      await open('admin', path, { route: (m, p, b) => (ok ? undefined : down!(m, p, b)) });
      expect(await screen.findByText('Could not load the data', {}, SLOW)).toBeTruthy();
      ok = true;
      fireEvent.focus(window);
      await waitFor(() => expect(screen.queryByText('Could not load the data')).toBeNull(), SLOW);
    },
  );

  it('#226: /settings says the data did not load', async () => {
    await open('admin', '/settings', { route: down });
    expect(await screen.findByText('Could not load the data', {}, SLOW)).toBeTruthy();
  });

  it('#226: a role tick while the data is not loaded does not save the defaults', async () => {
    // The server holds: reception may do nothing. The screen never got that.
    const fetch = await open('admin', '/settings', { route: down });
    await heading();
    const tick = screen.queryByRole('checkbox', { name: /Inventory count.*Reception/i });
    if (tick) fireEvent.click(tick);
    const sent = fetch.mock.calls
      .filter(([, init]) => init?.method === 'PATCH')
      .map(([, init]) => String(init?.body));
    expect(sent).toEqual([]);
  });

  it('#226: /settings offers no dataset control until a load succeeds, then shows the stored values', async () => {
    let ok = false;
    const data = stockFixture();
    data.settings.saluteText = 'Super';
    await open('admin', '/settings', {
      data,
      route: (m, p, b) => (ok ? undefined : down!(m, p, b)),
    });
    await screen.findByText('Could not load the data', {}, SLOW);
    const main = within(screen.getByRole('main'));
    expect(main.queryAllByRole('checkbox')).toEqual([]);
    expect(main.queryByRole('button', { name: /restore|backup|excel|thresholds/i })).toBeNull();
    expect(main.queryByDisplayValue('Super')).toBeNull();
    // The PINs have their own endpoint
    expect(main.getAllByLabelText('New PIN').length).toBe(3);
    ok = true;
    fireEvent.focus(window);
    expect(await screen.findByDisplayValue('Super', {}, SLOW)).toBeTruthy();
  });

  it('#227: a failed first load does not move a deep link by the default roles', async () => {
    // The admin gave reception the Stock page; the permissions are unknown while /data fails
    await open('reception', '/stock', { route: down });
    await screen.findByText('Could not load the data', {}, SLOW);
    expect(window.location.pathname).toBe('/stock');
  });

  it('#227: / shows the load error, and goes to the home page after Try again', async () => {
    let ok = false;
    await open('reception', '/', { route: (m, p, b) => (ok ? undefined : down!(m, p, b)) });
    expect(await screen.findByText('Could not load the data', {}, SLOW)).toBeTruthy();
    expect(window.location.pathname).toBe('/');
    ok = true;
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await at('/checklist');
  });

  it('#227: a housekeeper on /settings with a failed load gets no PIN forms', async () => {
    await open('housekeeper', '/settings', { route: down });
    await screen.findByText('Could not load the data', {}, SLOW);
    expect(screen.queryAllByLabelText('New PIN')).toEqual([]);
  });

  it('#226: /settings offers no dataset control while the data is loading', async () => {
    await open('admin', '/settings', { hang: true });
    expect((await screen.findAllByLabelText('New PIN', {}, SLOW)).length).toBe(3);
    const main = within(screen.getByRole('main'));
    expect(main.queryAllByRole('checkbox')).toEqual([]);
    expect(main.queryByRole('button', { name: /restore|backup|excel|thresholds/i })).toBeNull();
  });

  it('/guides says its data did not load', async () => {
    await open('admin', '/guides', {
      route: (_m, p) => (p === '/guides' ? { status: 500, body: {} } : undefined),
    });
    expect(await screen.findByRole('alert', {}, SLOW)).toBeTruthy();
  });

  it.each(ADMIN_PAGES)('%s draws with an empty database', async (path) => {
    await open('admin', path, { data: emptyStockData() });
    await heading();
    expect(screen.queryByRole('button', { name: 'Reload' })).toBeNull();
  });

  it.each([
    ['housekeeper', '/counter'],
    ['housekeeper', '/cleaning'],
  ])('%s on an empty %s is told to ask the admin, with no set-up control', async (role, path) => {
    await open(role, path, { data: emptyStockData() });
    expect(await screen.findByText('Ask the admin to set this up.', {}, SLOW)).toBeTruthy();
    const main = within(screen.getByRole('main'));
    expect(main.queryAllByRole('button', { name: /add|set up/i })).toEqual([]);
    expect(main.queryAllByRole('link', { name: /add|set up|stock|settings/i })).toEqual([]);
  });
});

describe('language on every page', () => {
  it.each(['et', 'ru'])(
    '%s: each admin page draws translated, with <html lang>',
    async (lang) => {
      localStorage.setItem('lang', lang);
      window.history.replaceState(null, '', '/stock');
      mockPageApi({ route: withGuides() });
      const { default: App } = await import('./App');
      render(<App />);
      const { LANGUAGES } = await import('./context/I18nContext');
      const t = LANGUAGES.find((l) => l.code === lang)!.messages;
      const names = Object.entries(t.nav)
        .filter(([k]) =>
          [
            'stock',
            'counter',
            'checklist',
            'guides',
            'rooms',
            'cleaning',
            'team',
            'settings',
          ].includes(k),
        )
        .map(([, v]) => v as string);
      expect(names).toHaveLength(8);
      for (const name of names) {
        const link = (await screen.findAllByRole('link', { name }, SLOW))[0]!;
        fireEvent.click(link);
        await waitFor(() => expect(link.getAttribute('aria-current')).toBe('page'), SLOW);
        await heading();
      }
      expect(document.documentElement.lang).toBe(lang);
      expect(screen.queryByRole('link', { name: 'Settings' })).toBeNull();
    },
    60_000,
  );
});
