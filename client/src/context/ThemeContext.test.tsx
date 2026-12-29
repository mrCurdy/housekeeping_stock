import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mockApp, stockFixture } from '@/test/fixtures';

const ANNA = { id: 'm1', name: 'Anna', look: { palette: 'graphite', theme: 'dark' } };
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
  localStorage.setItem('palette', 'lagoon');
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
    await waitFor(() => expect(html.dataset.palette).toBe('graphite'));
    expect(html.dataset.theme).toBe('dark');
    await userEvent.click(screen.getByRole('button', { name: 'Log out' }));
    await screen.findByText('Enter your PIN');
    await waitFor(() => expect(html.dataset.palette).toBe('lagoon'));
    expect(html.dataset.theme).toBe('light');
  });

  it("toggle while member sends PUT and doesn't write localStorage", async () => {
    const fetch = await open(ANNA);
    await userEvent.click(await screen.findByRole('button', { name: 'Switch colours to Aurora' }));
    await waitFor(() => expect(html.dataset.palette).toBeUndefined());
    await userEvent.click(screen.getByRole('button', { name: 'Switch to light theme' }));
    await userEvent.click(screen.getByRole('button', { name: 'Switch to dark theme' }));
    await waitFor(() => expect(puts(fetch)).toHaveLength(3));
    expect(JSON.parse(String(puts(fetch)[0]![1]!.body))).toEqual({ palette: 'aurora' });
    expect(JSON.parse(String(puts(fetch)[1]![1]!.body))).toEqual({ theme: 'light' });
    expect(JSON.parse(String(puts(fetch)[2]![1]!.body))).toEqual({ theme: 'dark' });
    expect(localStorage.getItem('palette')).toBe('lagoon');
    expect(localStorage.getItem('theme')).toBe('light');
  });

  it('a shared session keeps the device choice and its toggles', async () => {
    const fetch = await open();
    await userEvent.click(
      await screen.findByRole('button', { name: 'Switch colours to Graphite' }),
    );
    expect(localStorage.getItem('palette')).toBe('graphite');
    expect(html.dataset.palette).toBe('graphite');
    await userEvent.click(screen.getByRole('button', { name: 'Switch to dark theme' }));
    expect(localStorage.getItem('theme')).toBe('dark');
    expect(html.dataset.theme).toBe('dark');
    // The palette button stays in both themes
    expect(screen.getByRole('button', { name: 'Switch colours to Aurora' })).toBeDefined();
    expect(puts(fetch)).toHaveLength(0);
  });

  it('#150 removed values on the device mean light Aurora', async () => {
    localStorage.setItem('palette', 'sunset');
    localStorage.setItem('theme', 'system');
    await open();
    expect(await screen.findByRole('button', { name: 'Switch colours to Lagoon' })).toBeDefined();
    expect(html.dataset.theme).toBe('light');
    expect(html.dataset.palette).toBeUndefined();
  });
});

describe('theme-init.js (before first paint)', () => {
  const script = readFileSync(resolve(__dirname, '../../public/theme-init.js'), 'utf8');
  it.each([
    ['dark', 'graphite', 'dark', 'graphite'],
    ['aurora', 'sunset', 'light', undefined],
    ['system', 'lagoon', 'light', 'lagoon'],
  ])('#150 stored %s / %s', (theme, palette, wantTheme, wantPalette) => {
    localStorage.setItem('theme', theme);
    localStorage.setItem('palette', palette);
    new Function(script)();
    expect(html.dataset.theme).toBe(wantTheme);
    expect(html.dataset.palette).toBe(wantPalette);
  });
});

describe('#154: the browser bar colour (meta theme-color)', () => {
  it('theme-color follows the palette and the theme', async () => {
    // jsdom loads no stylesheet: stand in for the `--glow-top` token of each look
    const real = window.getComputedStyle.bind(window);
    const spy = vi.spyOn(window, 'getComputedStyle').mockImplementation((el, pseudo) => {
      if (el !== html) return real(el, pseudo);
      const look = `${html.dataset.palette ?? 'aurora'}-${html.dataset.theme}`;
      return {
        getPropertyValue: (name: string) => (name === '--glow-top' ? ` top-${look}` : ''),
      } as CSSStyleDeclaration;
    });
    const meta = document.head.appendChild(document.createElement('meta'));
    meta.name = 'theme-color';

    const { ThemeProvider, useTheme } = await import('./ThemeContext');
    function Picker() {
      const { setTheme, setPalette } = useTheme();
      return (
        <>
          <button onClick={() => setTheme('dark')}>dark</button>
          <button onClick={() => setPalette('graphite')}>graphite</button>
          <button onClick={() => setPalette('aurora')}>aurora</button>
        </>
      );
    }
    render(
      <ThemeProvider>
        <Picker />
      </ThemeProvider>,
    );
    const click = (name: string) => userEvent.click(screen.getByRole('button', { name }));
    expect(meta.content).toBe('top-lagoon-light'); // the stored look, right after a reload
    await click('dark');
    expect(meta.content).toBe('top-lagoon-dark');
    await click('graphite');
    expect(meta.content).toBe('top-graphite-dark');
    await click('aurora');
    expect(meta.content).toBe('top-aurora-dark');
    meta.remove();
    spy.mockRestore();
  });
});
