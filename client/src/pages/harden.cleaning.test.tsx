import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { addDays, formatDate, todayLocal } from '@app/shared';
import { mockApp, stockFixture, today } from '@/test/fixtures';
import { installShims } from '@/test/render';

beforeEach(() => {
  installShims();
  window.history.replaceState(null, '', '/cleaning');
  localStorage.clear();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('cleaning dialog left open over midnight', () => {
  it('"Cleaned today" records the day it is pressed on', async () => {
    const fetch = mockApp(
      'admin',
      stockFixture({ rooms: [{ id: 'r101', number: '101' }] }),
      (method) =>
        method === 'POST' ? { status: 201, body: { cleanings: [], notes: [] } } : undefined,
    );
    const { default: App } = await import('../App');
    render(<App />);
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: /^Room 101: / }));
    const dialog = screen.getByRole('dialog');
    await user.type(within(dialog).getByRole('textbox', { name: 'Your name' }), 'Kati');

    // the phone is locked over midnight, the cursor still in the name field
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(addDays(todayLocal(), 1));
    act(() => void fireEvent(window, new Event('focus')));
    await user.click(within(dialog).getByRole('button', { name: 'Cleaned today' }));

    const post = () => fetch.mock.calls.find(([, init]) => init?.method === 'POST');
    await waitFor(() => expect(post()).toBeDefined());
    const next = formatDate(todayLocal());
    expect(next).not.toBe(today);
    expect(JSON.parse(String(post()![1]!.body)).date).toBe(next);
  });
});
