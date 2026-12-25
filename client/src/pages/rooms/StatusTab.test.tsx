import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mockApp, stockFixture } from '@/test/fixtures';

const entry = (status: string) => ({ status, by: 'Ann', at: '2026-01-01T00:00:00.000Z' });

const data = () =>
  stockFixture({
    rooms: [{ id: 'r2', number: '2' }],
    roomUnits: [{ id: 'door', name: 'Door' }],
    unitStatus: { r2: { door: entry('fix') } },
  });

beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({
    matches: false,
    addEventListener() {},
    removeEventListener() {},
  }));
  window.history.replaceState(null, '', '/rooms');
  localStorage.clear();
});
afterEach(() => vi.unstubAllGlobals());

describe('rooms status tab', () => {
  it("a room chip opens the room on Inspection with its unit's group expanded", async () => {
    const user = userEvent.setup();
    mockApp('admin', data());
    const { default: App } = await import('../../App');
    render(<App />);
    const card = await screen.findByRole('article', { name: 'Door' });
    const chip = within(card).getByRole('button', { name: 'Status of Door in room 2' });
    expect(chip).toHaveTextContent('2');

    await user.click(chip);
    expect(screen.queryByRole('menu')).toBeNull();
    expect(screen.queryByRole('dialog')).toBeNull();
    await waitFor(() => expect(window.location.pathname).toBe('/rooms/inspection'));
    expect(window.location.search).toBe('?room=r2&unit=door');
    const room = await screen.findByRole('article', { name: 'Room 2' });
    expect(within(room).getByRole('combobox', { name: 'Status of Door in room 2' })).toBeVisible();
  });
});
