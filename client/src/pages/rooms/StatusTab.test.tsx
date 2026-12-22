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
  // jsdom has no <dialog> methods
  HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) {
    this.open = false;
  };
  window.history.replaceState(null, '', '/rooms');
  localStorage.clear();
});
afterEach(() => vi.unstubAllGlobals());

const open = async () => {
  mockApp('admin', data());
  const { default: App } = await import('../../App');
  render(<App />);
  const card = await screen.findByRole('article', { name: 'Door' });
  return card;
};

const pickOk = async (user: ReturnType<typeof userEvent.setup>, card: HTMLElement) => {
  await user.selectOptions(
    within(card).getByRole('combobox', { name: 'Status of Door in room 2' }),
    'ok',
  );
  return screen.getByRole('dialog');
};

describe('rooms status tab', () => {
  it('changing a row to green removes it after WhoDialog confirm', async () => {
    const user = userEvent.setup();
    const card = await open();
    const dialog = await pickOk(user, card);
    await user.type(within(dialog).getByRole('textbox', { name: 'Your name' }), 'Bo');
    await user.click(within(dialog).getByRole('button', { name: 'Confirm' }));
    await waitFor(() => expect(screen.queryByRole('article', { name: 'Door' })).toBeNull());
    expect(screen.getByText('Nothing to fix')).toBeInTheDocument();
  });

  it('Cancel in WhoDialog changes nothing', async () => {
    const user = userEvent.setup();
    const card = await open();
    const dialog = await pickOk(user, card);
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(within(card).getByRole('combobox', { name: 'Status of Door in room 2' })).toHaveValue(
      'fix',
    );
  });
});
