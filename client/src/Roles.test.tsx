import { render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mockApp, stockFixture } from '@/test/fixtures';

beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({
    matches: false,
    addEventListener() {},
    removeEventListener() {},
  }));
  Element.prototype.scrollTo ??= () => {}; // the Stock overview centres the day; jsdom lacks it
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  // The router reads the URL when App is imported, so every test gets a fresh one
  vi.resetModules();
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** Opens `path` as `role` and waits until the menu is drawn (the cat button is always there). */
async function open(
  role: string,
  path: string,
  data = stockFixture(),
  member?: { id: string; name: string },
) {
  window.history.replaceState(null, '', path);
  mockApp(role, data, undefined, member);
  const { default: App } = await import('./App');
  render(<App />);
  await screen.findAllByRole('button', { name: 'Show a cat' });
}

const PAGES = [
  'My day',
  'Stock',
  'Inventory count',
  'Checklist',
  'Room statuses',
  'General cleaning',
  'Dispatcher',
  'Settings',
  'Game',
];
/** The NAV entries shown (the desktop sidebar; the drawer is closed). */
const nav = () => PAGES.filter((name) => screen.queryAllByRole('link', { name }).length > 0);

describe('pages per role', () => {
  it.each([
    ['admin', PAGES.slice(1), '/stock'],
    ['housekeeper', ['Inventory count', 'General cleaning', 'Game'], '/counter'],
    ['reception', ['Checklist', 'Game'], '/checklist'],
  ])('%s sees only its pages and starts on its home page', async (role, pages, home) => {
    await open(role, '/');
    expect(nav()).toEqual(pages);
    await waitFor(() => expect(window.location.pathname).toBe(home));
  });

  it.each([
    ['housekeeper', '/checklist', '/counter'],
    ['housekeeper', '/settings', '/counter'],
    ['housekeeper', '/rooms', '/counter'],
    ['reception', '/counter', '/checklist'],
    ['reception', '/counter/l1', '/checklist'],
    ['reception', '/cleaning', '/checklist'],
    ['housekeeper', '/stock', '/counter'],
    ['reception', '/stock', '/checklist'],
  ])('%s opening %s is sent to %s', async (role, path, home) => {
    await open(role, path);
    await waitFor(() => expect(window.location.pathname).toBe(home));
  });

  it('Team NAV only for admin; housekeeper redirected from /team', async () => {
    await open('housekeeper', '/team');
    expect(nav()).not.toContain('Dispatcher');
    await waitFor(() => expect(window.location.pathname).toBe('/counter'));
  });

  it('member session lands on /my-day, NAV first, Counter and Cleaning follow', async () => {
    await open('housekeeper', '/', stockFixture(), { id: 'm1', name: 'Anna' });
    await waitFor(() =>
      expect(nav()).toEqual(['My day', 'Inventory count', 'General cleaning', 'Game']),
    );
    await waitFor(() => expect(window.location.pathname).toBe('/my-day'));
  });

  it('shared housekeeper session has no My day and is redirected from /my-day', async () => {
    await open('housekeeper', '/my-day');
    expect(nav()).not.toContain('My day');
    await waitFor(() => expect(window.location.pathname).toBe('/counter'));
  });

  it('a role left no page sees a notice instead of a redirect loop', async () => {
    const data = stockFixture({
      settings: { rolePermissions: { housekeeper: [], reception: [] } },
    });
    await open('reception', '/stock', data);
    expect(await screen.findByText('No pages are open to you yet.')).toBeInTheDocument();
    expect(nav()).toEqual(['Game']); // the game is in every menu
  });

  it.each(['admin', 'housekeeper', 'reception'])(
    '%s opens /game from a direct link',
    async (role) => {
      await open(role, '/game');
      expect(await screen.findByRole('heading', { name: 'Game' })).toBeInTheDocument();
      expect(window.location.pathname).toBe('/game');
    },
  );

  it('a member session has the game too, and it is not its home page', async () => {
    await open('housekeeper', '/game', stockFixture(), { id: 'm1', name: 'Anna' });
    expect(await screen.findByRole('heading', { name: 'Game' })).toBeInTheDocument();
    await waitFor(() => expect(nav()).toContain('My day'));
    expect(window.location.pathname).toBe('/game');
  });

  it('the game never becomes the home page: / of a role with no pages says so', async () => {
    const data = stockFixture({
      settings: { rolePermissions: { housekeeper: [], reception: [] } },
    });
    await open('reception', '/', data);
    expect(await screen.findByText('No pages are open to you yet.')).toBeInTheDocument();
    expect(window.location.pathname).toBe('/');
  });

  it('a role with no pages can still open the game', async () => {
    const data = stockFixture({
      settings: { rolePermissions: { housekeeper: [], reception: [] } },
    });
    await open('reception', '/game', data);
    expect(await screen.findByRole('heading', { name: 'Game' })).toBeInTheDocument();
    expect(screen.queryByText('No pages are open to you yet.')).not.toBeInTheDocument();
  });

  it('the admin types in the Stock page', async () => {
    await open('admin', '/stock');
    expect(await screen.findByRole('spinbutton', { name: 'Total stock Towels' })).toBeEnabled();
  });

  it('the NAV follows the role permissions the admin set', async () => {
    const data = stockFixture({
      settings: { rolePermissions: { housekeeper: ['count'], reception: ['daily', 'cleaning'] } },
    });
    await open('reception', '/', data);
    await waitFor(() => expect(nav()).toEqual(['Stock', 'General cleaning', 'Game']));
    await waitFor(() => expect(window.location.pathname).toBe('/stock'));
    expect(await screen.findByRole('spinbutton', { name: 'Total stock Towels' })).toBeEnabled();
  });
});
