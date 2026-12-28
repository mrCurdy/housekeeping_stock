import { addDays, todayLocal } from '@app/shared';
import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mockApp, stockFixture, today, yesterday } from '@/test/fixtures';

beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({
    matches: false,
    addEventListener() {},
    removeEventListener() {},
  }));
  Element.prototype.scrollTo ??= () => {};
  window.history.replaceState(null, '', '/stock');
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const start = async (data = stockFixture()) => {
  const fetch = mockApp('admin', data);
  const { default: App } = await import('../App');
  render(<App />);
  return fetch;
};
const patches = (fetch: ReturnType<typeof mockApp>) =>
  fetch.mock.calls
    .filter(([, init]) => init?.method === 'PATCH' || init?.method === 'PUT')
    .map(([url]) => String(url));

/** The local day changes while the focused field keeps its draft (phone locked over midnight). */
const nextDay = () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(addDays(todayLocal(), 1));
  act(() => void fireEvent(window, new Event('focus')));
};

describe('stock page: a draft typed before midnight', () => {
  it('#184: an income is saved to the day it was typed for', async () => {
    const fetch = await start();
    const input = await screen.findByRole('spinbutton', { name: 'Income Towels' });
    await userEvent.setup().type(input, '5');
    nextDay();
    fireEvent.blur(input);
    expect(patches(fetch)).toEqual([`/api/records/towels/${today}`]);
  });

  it.each(['Consumption Towels', 'Total stock Towels'])(
    '#184: a typed %s is saved to the day it was typed for',
    async (name) => {
      const fetch = await start();
      const input = await screen.findByRole('spinbutton', { name });
      const user = userEvent.setup();
      await user.clear(input);
      await user.type(input, '7');
      nextDay();
      fireEvent.blur(input);
      expect(patches(fetch)).toEqual([`/api/records/towels/${today}`]);
    },
  );

  it('#184: departures are saved to the day they were typed for', async () => {
    const fetch = await start(stockFixture({ groups: [{ id: 'g1', name: 'DOUBLE' }] }));
    const input = await screen.findByRole('spinbutton', { name: /DOUBLE/ });
    await userEvent.setup().type(input, '4');
    nextDay();
    fireEvent.blur(input);
    expect(patches(fetch)).toEqual([`/api/departures/g1/${today}`]);
  });
});

describe('stock page: a turned day (#158)', () => {
  it('a figure typed before the turn goes to its own day, and typing goes on at once', async () => {
    Element.prototype.animate = vi.fn(() => ({ cancel() {} })) as unknown as Element['animate'];
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(
      new DOMRect(0, 0, 400, 300),
    );
    try {
      const fetch = await start();
      const user = userEvent.setup();
      const field = () => screen.getByRole('spinbutton', { name: 'Income Towels' });
      await screen.findByRole('spinbutton', { name: 'Income Towels' });
      await user.type(field(), '5');
      await user.click(screen.getByRole('button', { name: 'Previous day' }));
      // the page is mid-turn: the old day is a dead copy beside it
      expect(document.querySelector('[data-morph-layer="old"][inert]')).not.toBeNull();
      expect(patches(fetch)).toEqual([`/api/records/towels/${today}`]);
      await user.type(field(), '7');
      expect(field()).toHaveValue(7);
      fireEvent.blur(field());
      expect(patches(fetch)[1]).toBe(`/api/records/towels/${yesterday}`);
    } finally {
      vi.restoreAllMocks();
      Reflect.deleteProperty(Element.prototype, 'animate');
    }
  });
});

describe('stock items: shortage', () => {
  it.fails('#185: a negative total is marked as a shortage', async () => {
    await start(stockFixture({ records: { towels: { [yesterday]: { m: -3 } } } }));
    const total = await screen.findByRole('spinbutton', { name: 'Total stock Towels' });
    expect(total).toHaveValue(-3);
    expect(total.className).toContain('val-short');
  });
});
