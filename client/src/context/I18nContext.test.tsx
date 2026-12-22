import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mockApp, stockFixture } from '@/test/fixtures';

const MARIA = { id: 'm2', name: 'Maria', look: { lang: 'ru' } };
const html = document.documentElement;

/** Opens the app as `role` / `member`; PUT /me/look answers like the server (or fails). */
async function open(
  role: string,
  member?: { id: string; name: string; look?: object },
  fail = false,
) {
  let look: object = member?.look ?? {};
  window.history.replaceState(null, '', '/');
  const fetch = mockApp(
    role,
    stockFixture(),
    (method, path, body) => {
      if (method === 'PUT' && path === '/me/look') {
        if (fail) return { status: 500, body: { error: 'down' } };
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

/** Opens the header language menu (its label is in the current language) and picks `name`. */
async function pick(name: string) {
  await userEvent.click(await screen.findByRole('button', { name: /^(Language|Keel|Язык)$/ }));
  await userEvent.click(await screen.findByText(name));
}

beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({
    matches: false,
    addEventListener() {},
    removeEventListener() {},
  }));
  localStorage.clear();
  localStorage.setItem('lang', 'en');
  vi.resetModules();
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  localStorage.clear();
});

describe('Language: a member’s own language', () => {
  it('a member’s saved lang wins over the device; switching saves it to the profile, not localStorage', async () => {
    const fetch = await open('housekeeper', MARIA);
    await waitFor(() => expect(html.lang).toBe('ru'));
    await pick('Eesti');
    await waitFor(() => expect(html.lang).toBe('et'));
    await waitFor(() => expect(puts(fetch)).toHaveLength(1));
    expect(JSON.parse(String(puts(fetch)[0]![1]!.body))).toEqual({ lang: 'et' });
    expect(localStorage.getItem('lang')).toBe('en');
  });

  it('after logout the device lang is back', async () => {
    await open('housekeeper', MARIA);
    await waitFor(() => expect(html.lang).toBe('ru'));
    await userEvent.click(await screen.findByRole('button', { name: 'Выйти' }));
    await screen.findByText('Enter your PIN');
    // <html lang> is set in an effect, so it can trail the PIN screen under load
    await waitFor(() => expect(html.lang).toBe('en'));
  });

  it('a member without a saved lang sees the device’s language', async () => {
    localStorage.setItem('lang', 'et');
    await open('housekeeper', { id: 'm1', name: 'Anna' });
    await screen.findByRole('button', { name: 'Keel' });
    expect(html.lang).toBe('et');
  });

  it('a failed save shows the old language again', async () => {
    await open('housekeeper', MARIA, true);
    await waitFor(() => expect(html.lang).toBe('ru'));
    await pick('English');
    await waitFor(() => expect(html.lang).toBe('ru'));
    expect(localStorage.getItem('lang')).toBe('en');
  });

  it("admin's language choice is kept in localStorage across a remount", async () => {
    const fetch = await open('admin');
    await pick('Eesti');
    await waitFor(() => expect(html.lang).toBe('et'));
    expect(localStorage.getItem('lang')).toBe('et');
    expect(puts(fetch)).toHaveLength(0);
    cleanup();
    vi.resetModules();
    await open('admin');
    await screen.findByRole('button', { name: 'Keel' });
    expect(html.lang).toBe('et');
  });
});
