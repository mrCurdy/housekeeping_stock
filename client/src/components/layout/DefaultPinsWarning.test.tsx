import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mockApp, stockFixture } from '@/test/fixtures';

async function open(role: string, path = '/stock') {
  const server = { roles: ['admin', 'reception'] };
  window.history.replaceState(null, '', path);
  const fetch = mockApp(role, stockFixture(), (method, url) => {
    if (url === '/auth/default-pins') return { status: 200, body: { roles: server.roles } };
    if (method === 'PUT' && url === '/auth/pins') {
      server.roles = [];
      return { status: 204 };
    }
    if (url === '/auth/qr') return { status: 200, body: { active: false } };
    return undefined;
  });
  const { default: App } = await import('../../App');
  render(<App />);
  return Object.assign(fetch, { server });
}

beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({
    matches: false,
    addEventListener() {},
    removeEventListener() {},
  }));
  localStorage.clear();
  vi.resetModules();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('#124: default PINs warning', () => {
  it('tells the admin which roles, with a link to Settings, until the PINs are changed', async () => {
    await open('admin');
    const warning = await screen.findByText(/default PINs/i);
    expect(warning.closest('[role=alert]')).toHaveTextContent('Admin PIN, Reception PIN');

    await userEvent.click(screen.getByRole('link', { name: 'Change in Settings' }));
    const form = await screen.findByRole('form', { name: 'Admin PIN' });
    const [pin, repeat] = Array.from(form.querySelectorAll('input'));
    await userEvent.type(pin!, '4821');
    await userEvent.type(repeat!, '4821');
    await userEvent.click(form.querySelector('button[type=submit]')!);
    await waitFor(() => expect(screen.queryByText(/default PINs/i)).not.toBeInTheDocument());
  });

  it('is neither shown to nor asked for by other logins', async () => {
    const fetch = await open('housekeeper', '/counter');
    await screen.findByRole('button', { name: 'Log out' });
    await screen.findAllByRole('navigation');
    expect(screen.queryByText(/default PINs/i)).not.toBeInTheDocument();
    expect(fetch.mock.calls.some(([url]) => String(url).includes('default-pins'))).toBe(false);
  });
});

describe('#244: PINs changed on another device', () => {
  const asked = (fetch: Awaited<ReturnType<typeof open>>) =>
    fetch.mock.calls.filter(([url]) => String(url).includes('default-pins')).length;

  /** The warning is up; then the PINs stop being default on the server only. */
  async function changedElsewhere() {
    const fetch = await open('admin');
    await screen.findByText(/default PINs/i);
    fetch.server.roles = [];
    return fetch;
  }

  it('drops the warning by itself after the poll interval, then stops asking', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const fetch = await changedElsewhere();
    const { POLL_MS } = await import('@/context/StockContext');
    await act(() => vi.advanceTimersByTimeAsync(POLL_MS));
    await waitFor(() => expect(screen.queryByText(/default PINs/i)).not.toBeInTheDocument());
    const before = asked(fetch);
    await act(() => vi.advanceTimersByTimeAsync(POLL_MS * 2));
    expect(asked(fetch)).toBe(before);
  });

  it('drops the warning on coming back to the window', async () => {
    await changedElsewhere();
    act(() => void window.dispatchEvent(new Event('focus')));
    await waitFor(() => expect(screen.queryByText(/default PINs/i)).not.toBeInTheDocument());
  });
});
