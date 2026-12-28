import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mockApp, stockFixture } from '@/test/fixtures';

const ANNA = { id: 'm1', name: 'Anna', look: { palette: 'sunset', theme: 'dark' } };
const html = document.documentElement;

/** Opens the app as `member` (or the shared housekeeper); PUT /me/look answers like the server. */
async function open(member?: typeof ANNA) {
  let look: object = member?.look ?? {};
  window.history.replaceState(null, '', '/');
  const fetch = mockApp(
    'housekeeper',
    stockFixture(),
    (method, path, body) => {
      if (method === 'PUT' && path === '/me/look') {
        look = { ...look, ...(body as object) };
        return { status: 200, body: look };
      }
      if (path === '/me/day') return { status: 404, body: { error: 'none' } };
      return undefined;
    },
    member,
  );
  const { default: App } = await import('../App');
  render(<App />);
  return fetch;
}

const puts = (fetch: ReturnType<typeof mockApp>) =>
  fetch.mock.calls.filter(
    ([url, init]) => String(url).endsWith('/me/look') && init?.method === 'PUT',
  );

beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({
    matches: false,
    addEventListener() {},
    removeEventListener() {},
  }));
  localStorage.clear();
  localStorage.setItem('palette', 'ocean');
  localStorage.setItem('theme', 'light');
  vi.resetModules();
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  localStorage.clear();
  delete html.dataset.palette;
});

describe('Theme: a member’s own look', () => {
  it('member look overrides localStorage; logout restores device choice', async () => {
    await open(ANNA);
    await screen.findByRole('button', { name: 'Log out' });
    await waitFor(() => expect(html.dataset.palette).toBe('sunset'));
    expect(html.dataset.theme).toBe('dark');
    await userEvent.click(screen.getByRole('button', { name: 'Log out' }));
    await screen.findByText('Enter your PIN');
    await waitFor(() => expect(html.dataset.palette).toBe('ocean'));
    expect(html.dataset.theme).toBe('light');
  });

  it("toggle while member sends PUT and doesn't write localStorage", async () => {
    const fetch = await open(ANNA);
    await userEvent.click(await screen.findByRole('button', { name: 'Switch colours to Violet' }));
    await waitFor(() => expect(html.dataset.palette).toBeUndefined());
    await userEvent.click(screen.getByRole('button', { name: 'Switch to Aurora theme' }));
    await userEvent.click(screen.getByRole('button', { name: 'Switch to system theme' }));
    await waitFor(() => expect(puts(fetch)).toHaveLength(3));
    expect(JSON.parse(String(puts(fetch)[0]![1]!.body))).toEqual({ palette: 'violet' });
    expect(JSON.parse(String(puts(fetch)[1]![1]!.body))).toEqual({ theme: 'aurora' });
    expect(JSON.parse(String(puts(fetch)[2]![1]!.body))).toEqual({ theme: 'system' });
    expect(localStorage.getItem('palette')).toBe('ocean');
    expect(localStorage.getItem('theme')).toBe('light');
  });

  it('aurora hides the palette button and keeps the palette', async () => {
    await open();
    await userEvent.click(await screen.findByRole('button', { name: 'Switch to dark theme' }));
    await userEvent.click(screen.getByRole('button', { name: 'Switch to Aurora theme' }));
    expect(html.dataset.theme).toBe('aurora');
    expect(localStorage.getItem('theme')).toBe('aurora');
    expect(screen.queryByRole('button', { name: /^Switch colours/ })).toBeNull();
    expect(localStorage.getItem('palette')).toBe('ocean');
    expect(html.dataset.palette).toBe('ocean');
    await userEvent.click(screen.getByRole('button', { name: 'Switch to system theme' }));
    expect(screen.getByRole('button', { name: 'Switch colours to Berry' })).toBeDefined();
  });

  it('a shared session keeps the device choice and its toggles', async () => {
    const fetch = await open();
    await userEvent.click(await screen.findByRole('button', { name: 'Switch colours to Berry' }));
    expect(localStorage.getItem('palette')).toBe('berry');
    expect(html.dataset.palette).toBe('berry');
    expect(puts(fetch)).toHaveLength(0);
  });
});
