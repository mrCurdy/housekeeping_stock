import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { formatDate, type AppSettings } from '@app/shared';
import { mockApi } from '@/test/fetch';
import { mockApp, stockFixture, today } from '@/test/fixtures';

/** The Stock page needs `daily`: the staff roles get it here, to see what they still can't do. */
const staffDaily: AppSettings = {
  rolePermissions: { housekeeper: ['daily'], reception: ['daily'] },
};

const start = (role = 'admin', extra: object = {}) =>
  mockApi((_method, path) => {
    if (path === '/auth/me') return { status: 200, body: { role } };
    if (path === '/data') {
      return {
        status: 200,
        body: {
          items: [{ id: 'i1', name: 'Towels', multipliers: {} }],
          groups: [{ id: 'g1', name: 'DOUBLE' }],
          ...{ records: {}, groupRecords: {}, locations: [], counts: {} },
          ...{ tasks: [], checks: {}, notes: {}, stockCards: [], settings: {} },
          ...extra,
        },
      };
    }
    return { status: 200, body: {} };
  });

beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({
    matches: false,
    addEventListener() {},
    removeEventListener() {},
  }));
  Element.prototype.scrollTo ??= () => {}; // the overview centres the day; jsdom lacks it
  window.history.replaceState(null, '', '/stock');
});
afterEach(() => vi.unstubAllGlobals());

const cards = () => screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent);
/** The draggable wrapper around a card (the Card's parent). */
const wrapper = (title: string) =>
  screen.getByRole('heading', { level: 3, name: title }).closest('.border')!.parentElement!;

describe('stock page', () => {
  it('lets the admin move a card with the arrow keys on its grip', async () => {
    const fetch = start();
    const user = userEvent.setup();
    const { default: App } = await import('../App');
    render(<App />);

    const grip = await screen.findByRole('button', { name: 'Move Overview' });
    expect(cards()).toEqual(['Departures', 'Stock', 'Overview']);
    grip.focus();
    await user.keyboard('{ArrowUp}');
    expect(cards()).toEqual(['Departures', 'Overview', 'Stock']);
    expect(fetch).toHaveBeenCalledWith(
      '/api/stock-cards/order',
      expect.objectContaining({
        method: 'PUT',
        body: JSON.stringify({ order: ['departures', 'overview', 'items'] }),
      }),
    );
  });

  it('keeps Departures and Stock in one row while they are next to each other', async () => {
    start();
    const { default: App } = await import('../App');
    render(<App />);
    await screen.findByRole('heading', { name: 'Overview' });
    const row = wrapper('Departures').parentElement!;
    expect(wrapper('Stock').parentElement).toBe(row);
    expect(row.className).toContain('lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]');
    expect(wrapper('Overview').parentElement).not.toBe(row);
  });

  it('drops a dragged card on the place of the card under the pointer', async () => {
    const fetch = start();
    const { default: App } = await import('../App');
    render(<App />);
    const grip = await screen.findByRole('button', { name: 'Move Overview' });
    // Departures | Stock side by side, Overview below them
    const boxes = {
      Departures: { top: 0, left: 0, bottom: 300, right: 300 },
      Stock: { top: 0, left: 324, bottom: 400, right: 900 },
      Overview: { top: 424, left: 0, bottom: 800, right: 900 },
    };
    for (const [title, box] of Object.entries(boxes)) {
      wrapper(title).getBoundingClientRect = () =>
        ({ ...box, height: box.bottom - box.top, width: box.right - box.left }) as DOMRect;
    }
    fireEvent.pointerDown(grip, { button: 0, clientX: 20, clientY: 440, pointerId: 1 });
    fireEvent.pointerMove(grip, { clientX: 500, clientY: 100, pointerId: 1 });
    expect(wrapper('Stock').className).toContain('ring-primary');
    fireEvent.pointerUp(grip, { pointerId: 1 });
    expect(cards()).toEqual(['Departures', 'Overview', 'Stock']);
    expect(fetch).toHaveBeenCalledWith(
      '/api/stock-cards/order',
      expect.objectContaining({
        body: JSON.stringify({ order: ['departures', 'overview', 'items'] }),
      }),
    );
  });

  it('shows no grips to a housekeeper', async () => {
    start('housekeeper', { settings: staffDaily });
    const { default: App } = await import('../App');
    render(<App />);
    await screen.findByRole('heading', { name: 'Overview' });
    expect(screen.queryByRole('button', { name: /^Move / })).toBeNull();
  });

  it('opens an overview item to show its count per room', async () => {
    const today = formatDate(new Date());
    start('admin', {
      locations: [
        { id: 'r1', name: '1 level' },
        { id: 'r2', name: '2 level' },
      ],
      counts: { [today]: { r1: { i1: 3 }, gone: { i1: 2 } } },
    });
    const user = userEvent.setup();
    const { default: App } = await import('../App');
    render(<App />);

    const toggle = await screen.findByRole('button', { name: 'Towels' });
    expect(screen.queryByText('1 level')).toBeNull();
    await user.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');

    const cellsOf = (label: string) => {
      const row = screen.getByText(label).closest('tr')!;
      const col = [...row.parentElement!.parentElement!.querySelectorAll('thead th')].findIndex(
        (th) => th.getAttribute('data-day') === today,
      );
      return row.children[col]!.textContent;
    };
    expect(cellsOf('1 level')).toBe('3');
    expect(cellsOf('2 level')).toBe('—');
    expect(cellsOf('Removed rooms')).toBe('2');

    await user.click(toggle);
    expect(screen.queryByText('1 level')).toBeNull();
  });
});

describe('overview mouse wheel', () => {
  it('the wheel over the overview scrolls it sideways and leaves the page at the ends', async () => {
    start();
    const { default: App } = await import('../App');
    render(<App />);
    await screen.findByRole('heading', { name: 'Overview' });

    const scroller = within(wrapper('Overview')).getByRole('table').parentElement!;
    Object.defineProperties(scroller, {
      scrollWidth: { value: 1000 },
      clientWidth: { value: 400 },
    });
    scroller.scrollLeft = 0;
    /** True when the page is left to scroll (the event was not cancelled). */
    const wheel = (init: WheelEventInit) => fireEvent.wheel(scroller, init);

    expect(wheel({ deltaY: -100 })).toBe(true); // already at the start
    expect(wheel({ deltaY: 100 })).toBe(false);
    expect(scroller.scrollLeft).toBe(100);
    expect(wheel({ deltaY: 3, deltaMode: 1 })).toBe(false); // lines
    expect(scroller.scrollLeft).toBe(148);

    // left to the browser: Shift+wheel, zoom, a sideways swipe
    expect(wheel({ deltaY: 100, shiftKey: true })).toBe(true);
    expect(wheel({ deltaY: 100, ctrlKey: true })).toBe(true);
    expect(wheel({ deltaX: 50, deltaY: 10 })).toBe(true);
    expect(scroller.scrollLeft).toBe(148);

    scroller.scrollLeft = 600;
    expect(wheel({ deltaY: 100 })).toBe(true); // at the end
  });
});

describe('overview on a phone', () => {
  it('keeps the name column narrow, wrapping names to two lines', async () => {
    start();
    const { default: App } = await import('../App');
    render(<App />);
    await screen.findByRole('heading', { name: 'Overview' });

    const name = within(wrapper('Overview')).getByText('Towels');
    expect(name).toHaveClass('max-sm:w-20', 'max-sm:line-clamp-2', 'max-sm:whitespace-normal');
    expect(name).not.toHaveClass('max-sm:break-words');
  });
});

describe('stock items', () => {
  const total = (item: string) => screen.getByRole('spinbutton', { name: `Total stock ${item}` });

  it('typing income updates the total', async () => {
    const fetch = mockApp('admin');
    const user = userEvent.setup();
    const { default: App } = await import('../App');
    render(<App />);

    expect(await screen.findByRole('spinbutton', { name: 'Total stock Towels' })).toHaveValue(10);
    await user.type(screen.getByRole('spinbutton', { name: 'Income Towels' }), '5{Enter}');
    expect(total('Towels')).toHaveValue(15);
    expect(fetch).toHaveBeenCalledWith(
      `/api/records/towels/${today}`,
      expect.objectContaining({ method: 'PATCH', body: JSON.stringify({ i: 5 }) }),
    );
  });

  it('× clears a manual value', async () => {
    const fetch = mockApp('admin');
    const user = userEvent.setup();
    const { default: App } = await import('../App');
    render(<App />);

    expect(await screen.findByRole('spinbutton', { name: 'Total stock Sheets' })).toHaveValue(7);
    const row = total('Sheets').closest('tr')!;
    await user.click(within(row).getByRole('button', { name: 'Clear manual value' }));
    expect(total('Sheets')).toHaveValue(4); // back to yesterday's count
    expect(within(row).queryByRole('button', { name: 'Clear manual value' })).toBeNull();
    expect(fetch).toHaveBeenCalledWith(
      `/api/records/sheets/${today}`,
      expect.objectContaining({ method: 'PATCH', body: JSON.stringify({ m: null }) }),
    );
  });

  it('a housekeeper sees no rename or remove controls', async () => {
    mockApp('housekeeper', stockFixture({ settings: staffDaily }));
    const { default: App } = await import('../App');
    render(<App />);

    expect(
      await screen.findByRole('spinbutton', { name: 'Total stock Towels' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Towels', { selector: 'span' })).toBeInTheDocument();
    expect(screen.queryByRole('textbox', { name: 'Stock name' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Remove Towels' })).toBeNull();
  });

  it('the admin sees them', async () => {
    mockApp('admin');
    const { default: App } = await import('../App');
    render(<App />);

    expect(await screen.findByRole('button', { name: 'Remove Towels' })).toBeInTheDocument();
    expect(screen.getAllByRole('textbox', { name: 'Stock name' })).toHaveLength(2);
  });
});

describe('header', () => {
  it.each(['admin', 'housekeeper', 'reception'])(
    'has no Excel, Backup or Restore for the %s',
    async (role) => {
      mockApp(role, stockFixture({ settings: staffDaily }));
      const { default: App } = await import('../App');
      render(<App />);
      expect(
        await screen.findByRole('spinbutton', { name: 'Total stock Towels' }),
      ).toBeInTheDocument();
      const header = screen.getByRole('banner');
      for (const name of [/Excel/, /Backup/, /Restore/]) {
        expect(within(header).queryByRole('button', { name })).not.toBeInTheDocument();
      }
    },
  );
});
