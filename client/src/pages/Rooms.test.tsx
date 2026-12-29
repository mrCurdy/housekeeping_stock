import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { addDays, formatDate, type StockData } from '@app/shared';
import { mockApp, stockFixture } from '@/test/fixtures';

const daysAgo = (n: number) => formatDate(addDays(new Date(), -n));

const rooms = (extra: Partial<StockData> = {}) =>
  stockFixture({
    rooms: [
      { id: 'r10', number: '10' },
      { id: 'r2', number: '2', type: 'dbl', note: 'Sea view' },
    ],
    roomTypes: [{ id: 'dbl', name: 'Double' }],
    roomUnits: [
      { id: 'bed', name: 'Bed' },
      { id: 'shower', name: 'Shower' },
    ],
    ...extra,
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
  Element.prototype.scrollTo ??= () => {}; // a housekeeper is redirected to the Counter page
  window.history.replaceState(null, '', '/rooms/inspection');
  localStorage.clear();
});
afterEach(() => vi.unstubAllGlobals());

const card = (number: string) => screen.getByRole('article', { name: `Room ${number}` });

const renderApp = async () => {
  const { default: App } = await import('../App');
  return render(<App />);
};

const titles = () => screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent);

describe('rooms page', () => {
  it('shows the cards level by level with type and note', async () => {
    mockApp('admin', rooms());
    await renderApp();
    await screen.findByRole('heading', { level: 3, name: '2' });
    expect(titles()).toEqual(['10', '2']);
    expect(screen.getAllByRole('link', { name: 'Room statuses' }).length).toBeGreaterThan(0);
    expect(within(card('2')).getByText('Double')).toBeInTheDocument();
    expect(within(card('2')).getByRole('textbox', { name: 'Room note 2' })).toHaveValue('Sea view');
  });

  it('adds a column of full cards only where each gets 28rem (#250)', async () => {
    mockApp('admin', rooms());
    await renderApp();
    await screen.findByRole('heading', { level: 3, name: '2' });
    expect(card('2').parentElement).toHaveClass(
      'grid-cols-[repeat(auto-fill,minmax(min(100%,28rem),1fr))]',
    );
  });

  it('a card has no cleaning line, Cleaned button or history', async () => {
    mockApp('admin', rooms({ cleanings: { r10: [{ date: daysAgo(1), by: 'Ann' }] } }));
    await renderApp();
    await screen.findByRole('heading', { level: 3, name: '10' });
    expect(within(card('10')).queryByText(/Cleaned/)).toBeNull();
    expect(within(card('2')).queryByText('No general cleaning yet')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Cleaned' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Cleaning history' })).toBeNull();
  });

  it('has no add-room form (rooms are added in Settings)', async () => {
    mockApp('admin', rooms());
    await renderApp();
    await screen.findByRole('heading', { level: 3, name: '2' });
    expect(screen.queryByRole('button', { name: 'Add room' })).toBeNull();
  });

  it('saves the note on blur', async () => {
    const fetch = mockApp('admin', rooms());
    const user = userEvent.setup();
    await renderApp();

    const note = await screen.findByRole('textbox', { name: 'Room note 10' });
    await user.type(note, 'Bathtub, no shower');
    await user.tab();
    expect(fetch).toHaveBeenCalledWith(
      '/api/rooms/r10',
      expect.objectContaining({
        method: 'PATCH',
        body: JSON.stringify({ note: 'Bathtub, no shower' }),
      }),
    );
  });

  it('changes a status through the dialog; Cancel sends nothing', async () => {
    const fetch = mockApp('admin', rooms(), (method, path, body) =>
      method === 'PUT' && path === '/rooms/r10/units/bed'
        ? { status: 200, body: { ...(body as object), at: new Date().toISOString() } }
        : undefined,
    );
    const user = userEvent.setup();
    await renderApp();

    const select = await screen.findByRole('combobox', { name: 'Status of Bed in room 10' });
    expect(select).toHaveValue('ok');

    await user.selectOptions(select, 'fix');
    let dialog = screen.getByRole('dialog');
    await user.type(within(dialog).getByRole('textbox', { name: 'Your name' }), 'Mari');
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(select).toHaveValue('ok');
    expect(fetch).not.toHaveBeenCalledWith('/api/rooms/r10/units/bed', expect.anything());

    await user.selectOptions(select, 'fix');
    dialog = screen.getByRole('dialog');
    await user.type(within(dialog).getByRole('textbox', { name: 'Your name' }), 'Mari');
    await user.type(within(dialog).getByRole('textbox', { name: 'Note' }), 'Broken leg');
    await user.click(within(dialog).getByRole('button', { name: 'Confirm' }));

    expect(fetch).toHaveBeenCalledWith(
      '/api/rooms/r10/units/bed',
      expect.objectContaining({
        method: 'PUT',
        body: JSON.stringify({ status: 'fix', by: 'Mari', note: 'Broken leg' }),
      }),
    );
    await waitFor(() => expect(select).toHaveValue('fix'));
    expect(within(card('10')).getByText('Broken leg')).toBeInTheDocument();
    expect(within(card('10')).getByText(/Mari/)).toBeInTheDocument();
  });

  it('needs a name before confirming a status', async () => {
    mockApp('admin', rooms());
    const user = userEvent.setup();
    await renderApp();

    await user.selectOptions(
      await screen.findByRole('combobox', { name: 'Status of Bed in room 10' }),
      'fix',
    );
    expect(
      within(screen.getByRole('dialog')).getByRole('button', { name: 'Confirm' }),
    ).toBeDisabled();
  });

  it('renames a card and deletes it after confirming', async () => {
    const fetch = mockApp('admin', rooms());
    const user = userEvent.setup();
    await renderApp();

    await user.click(
      within(await screen.findByRole('article', { name: 'Room 10' })).getByRole('button', {
        name: 'Edit room 10',
      }),
    );
    const number = within(card('10')).getByRole('textbox', { name: 'Room number' });
    await user.clear(number);
    await user.type(number, '11');
    await user.click(within(card('10')).getByRole('button', { name: 'Save' }));
    expect(await screen.findByRole('heading', { level: 3, name: '11' })).toBeInTheDocument();
    expect(fetch).toHaveBeenCalledWith(
      '/api/rooms/r10',
      expect.objectContaining({ method: 'PATCH', body: JSON.stringify({ number: '11' }) }),
    );

    await user.click(within(card('11')).getByRole('button', { name: 'Edit room 11' }));
    await user.click(within(card('11')).getByRole('button', { name: 'Delete room 11' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Remove' }));
    expect(screen.queryByRole('heading', { level: 3, name: '11' })).toBeNull();
    expect(fetch).toHaveBeenCalledWith(
      '/api/rooms/r10',
      expect.objectContaining({ method: 'DELETE' }),
    );
  });

  it('without units the admin gets a link to Settings', async () => {
    mockApp('admin', rooms({ roomUnits: [] }));
    await renderApp();
    expect(await screen.findByText('No room units set up yet')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open Settings' })).toHaveAttribute(
      'href',
      '/settings',
    );
  });

  it('without rooms the admin is pointed to Settings', async () => {
    mockApp('admin', rooms({ rooms: [] }));
    await renderApp();
    expect(await screen.findByText('No rooms yet')).toBeInTheDocument();
    expect(screen.getByText('Add the rooms in Settings.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open Settings' })).toHaveAttribute(
      'href',
      '/settings',
    );
  });
});

describe('rooms filter bar', () => {
  const by = { by: 'Ann', at: '2026-11-01T10:00:00.000Z' };
  /** 101 all green, 102 yellow, 201 red. */
  const floors = () =>
    rooms({
      rooms: ['201', '102', '101'].map((number) => ({ id: `r${number}`, number })),
      unitStatus: {
        r102: { bed: { status: 'attention', ...by } },
        r201: { shower: { status: 'fix', ...by } },
      },
    });
  const levels = () => screen.getByRole('group', { name: 'Level' });
  const pressed = (name: string) =>
    within(levels()).getByRole('button', { name }).getAttribute('aria-pressed');

  it('level buttons come from the rooms; one shows only that level, All shows all', async () => {
    mockApp('admin', floors());
    const user = userEvent.setup();
    await renderApp();
    await screen.findByRole('heading', { level: 3, name: '101' });

    expect(
      within(levels())
        .getAllByRole('button')
        .map((b) => b.textContent),
    ).toEqual(['All', '1', '2']);
    expect(pressed('All')).toBe('true');

    await user.click(within(levels()).getByRole('button', { name: '2' }));
    expect(titles()).toEqual(['201']);
    expect(pressed('2')).toBe('true');
    expect(pressed('All')).toBe('false');

    await user.click(within(levels()).getByRole('button', { name: 'All' }));
    expect(titles()).toEqual(['101', '102', '201']);
  });

  it('the attention toggle reorders the cards; pressing it again restores the number order', async () => {
    mockApp('admin', floors());
    const user = userEvent.setup();
    await renderApp();
    await screen.findByRole('heading', { level: 3, name: '101' });

    const attention = screen.getByRole('button', { name: 'Needs attention first' });
    await user.click(attention);
    expect(attention).toHaveAttribute('aria-pressed', 'true');
    expect(titles()).toEqual(['201', '102', '101']);

    expect(screen.queryByRole('button', { name: 'Recently cleaned last' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Recently cleaned first' })).toBeNull();

    await user.click(attention);
    expect(attention).toHaveAttribute('aria-pressed', 'false');
    expect(titles()).toEqual(['101', '102', '201']);
  });

  it('hide-green hides an all-green room', async () => {
    mockApp('admin', floors());
    const user = userEvent.setup();
    await renderApp();
    await screen.findByRole('heading', { level: 3, name: '101' });

    await user.click(screen.getByRole('button', { name: 'Hide all-green rooms' }));
    expect(titles()).toEqual(['102', '201']);
  });

  it('remembers the view on this device', async () => {
    mockApp('admin', floors());
    const user = userEvent.setup();
    const { unmount } = await renderApp();
    await screen.findByRole('heading', { level: 3, name: '101' });
    await user.click(within(levels()).getByRole('button', { name: '2' }));
    await user.click(screen.getByRole('button', { name: 'Needs attention first' }));
    unmount();

    await renderApp();
    await screen.findByRole('heading', { level: 3, name: '201' });
    expect(titles()).toEqual(['201']);
    expect(pressed('2')).toBe('true');
    expect(screen.getByRole('button', { name: 'Needs attention first' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  it('a stored level that no longer exists falls back to All', async () => {
    localStorage.setItem(
      'rooms.view',
      JSON.stringify({ level: '7', sort: 'number', hideGreen: false }),
    );
    mockApp('admin', floors());
    await renderApp();
    await screen.findByRole('heading', { level: 3, name: '101' });
    expect(pressed('All')).toBe('true');
    expect(titles()).toEqual(['101', '102', '201']);
  });

  it('"Show all" resets the level and hide-green when nothing matches', async () => {
    mockApp(
      'admin',
      rooms({ rooms: ['101', '102', '201'].map((number) => ({ id: `r${number}`, number })) }),
    );
    const user = userEvent.setup();
    await renderApp();
    await screen.findByRole('heading', { level: 3, name: '101' });

    await user.click(within(levels()).getByRole('button', { name: '1' }));
    await user.click(screen.getByRole('button', { name: 'Hide all-green rooms' }));
    expect(screen.getByText('No rooms match')).toBeInTheDocument();
    expect(screen.queryAllByRole('heading', { level: 3 })).toHaveLength(0);

    await user.click(screen.getByRole('button', { name: 'Show all' }));
    expect(titles()).toEqual(['101', '102', '201']);
    expect(pressed('All')).toBe('true');
    expect(screen.getByRole('button', { name: 'Hide all-green rooms' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
  });

  it('Inspection shows green units by default; the button hides them', async () => {
    mockApp(
      'admin',
      rooms({
        unitStatus: { r2: { bed: { status: 'fix', by: 'Ann', at: '2026-01-01T00:00:00.000Z' } } },
      }),
    );
    const user = userEvent.setup();
    await renderApp();
    await screen.findByRole('heading', { level: 3, name: '2' });
    const unit = (name: string, room: string) =>
      screen.queryByRole('combobox', { name: `Status of ${name} in room ${room}` });
    const toggle = screen.getByRole('button', { name: 'Show green' });
    expect(toggle).toHaveAttribute('aria-pressed', 'true');
    expect(unit('Shower', '2')).toBeVisible();

    await user.click(toggle);
    expect(toggle).toHaveAttribute('aria-pressed', 'false');
    expect(unit('Shower', '2')).toBeNull();
    expect(unit('Bed', '10')).toBeNull();
    expect(unit('Bed', '2')).toBeVisible();
    expect(card('10')).toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem('rooms.view')!)).toMatchObject({ showGreen: false });
  });

  it.each([
    ['compact view, opened from a tile', false],
    ['desktop split card', true],
  ])('a room opened on Inspection lists every unit with showGreen off: %s', async (_, desktop) => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query.includes('min-width') && desktop,
      addEventListener() {},
      removeEventListener() {},
    }));
    localStorage.setItem('rooms.view', JSON.stringify({ showGreen: false, mode: 'compact' }));
    mockApp('admin', rooms());
    const user = userEvent.setup();
    await renderApp();
    await screen.findByRole('button', { name: 'Hide all-green rooms' });
    await user.click(await screen.findByRole('button', { name: 'Open room 10' }));
    for (const unit of ['Bed', 'Shower']) {
      expect(
        within(card('10')).getByRole('combobox', { name: `Status of ${unit} in room 10` }),
      ).toBeVisible();
    }
  });

  it('Show green is offered only in the full cards list', async () => {
    localStorage.setItem('rooms.view', JSON.stringify({ showGreen: false }));
    mockApp('admin', rooms());
    const user = userEvent.setup();
    await renderApp();
    const toggle = () => screen.queryByRole('button', { name: 'Show green' });
    await screen.findByRole('button', { name: 'Hide all-green rooms' });
    expect(toggle()).toBeVisible();

    await user.click(screen.getByRole('button', { name: 'Compact tiles' }));
    expect(toggle()).toBeNull();
    expect(JSON.parse(localStorage.getItem('rooms.view')!)).toMatchObject({ showGreen: false });

    await user.click(screen.getByRole('button', { name: 'Full cards' }));
    expect(toggle()).toHaveAttribute('aria-pressed', 'false');
  });

  it('Show green is not offered on desktop', async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query.includes('min-width'),
      addEventListener() {},
      removeEventListener() {},
    }));
    mockApp('admin', rooms());
    await renderApp();
    await screen.findByRole('button', { name: 'Hide all-green rooms' });
    expect(screen.queryByRole('button', { name: 'Show green' })).toBeNull();
  });

  it('no filter bar or search without rooms', async () => {
    mockApp('admin', rooms({ rooms: [] }));
    await renderApp();
    await screen.findByText('No rooms yet');
    expect(screen.queryByRole('group', { name: 'Level' })).toBeNull();
    expect(screen.queryByRole('textbox', { name: 'Search rooms' })).toBeNull();
  });
});

describe('rooms search', () => {
  /** 101, 103, 301, 315 (Double), 205 (Double). */
  const hotel = () =>
    rooms({
      rooms: [
        { id: 'r101', number: '101' },
        { id: 'r103', number: '103' },
        { id: 'r301', number: '301' },
        { id: 'r315', number: '315', type: 'dbl' },
        { id: 'r205', number: '205', type: 'dbl' },
      ],
    });
  const search = () => screen.getByRole('textbox', { name: 'Search rooms' });

  it('the room search sits in the tab row on the Inspection tab and filters the cards', async () => {
    const user = userEvent.setup();
    mockApp('admin', rooms());
    await renderApp();
    await screen.findByRole('heading', { level: 3, name: '2' });

    expect(screen.getByRole('tablist').parentElement).toContainElement(search());
    expect(screen.getByRole('tabpanel')).not.toContainElement(search());
    await user.type(search(), '1');
    expect(titles()).toEqual(['10']);
    await user.click(screen.getByRole('tab', { name: 'Status' }));
    expect(screen.queryByRole('textbox', { name: 'Search rooms' })).toBeNull();
    // back to Inspection: forgotten (and the app's router is left there for the next tests)
    await user.click(screen.getByRole('tab', { name: 'Inspection' }));
    expect(search()).toHaveValue('');
  });
  const start = async () => {
    mockApp('admin', hotel());
    const user = userEvent.setup();
    await renderApp();
    await screen.findByRole('heading', { level: 3, name: '101' });
    return user;
  };

  it('a number matches from its first digit', async () => {
    const user = await start();
    expect(search()).toHaveAttribute('placeholder', 'Enter a room number');
    await user.type(search(), '3');
    expect(titles()).toEqual(['301', '315']);
    await user.type(search(), '0');
    expect(titles()).toEqual(['301']);
  });

  it('a room type name does not match; phones get the number keypad', async () => {
    const user = await start();
    expect(search()).toHaveAttribute('inputmode', 'numeric');
    await user.type(search(), 'DOU');
    expect(screen.getByText('No rooms match')).toBeInTheDocument();
  });

  it('searches every level; the level applies again once cleared with ×', async () => {
    const user = await start();
    const levels = screen.getByRole('group', { name: 'Level' });
    await user.click(within(levels).getByRole('button', { name: '2' }));
    expect(titles()).toEqual(['205']);

    await user.type(search(), '1');
    expect(titles()).toEqual(['101', '103']);
    expect(within(levels).getByRole('button', { name: '2' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );

    await user.click(screen.getByRole('button', { name: 'Clear search' }));
    expect(search()).toHaveValue('');
    expect(titles()).toEqual(['205']);
  });

  it('is not remembered', async () => {
    mockApp('admin', hotel());
    const user = userEvent.setup();
    const { unmount } = await renderApp();
    await user.type(await screen.findByRole('textbox', { name: 'Search rooms' }), '3');
    unmount();
    await renderApp();
    await screen.findByRole('heading', { level: 3, name: '101' });
    expect(search()).toHaveValue('');
    expect(titles()).toHaveLength(5);
  });

  it('"Show all" also clears the search', async () => {
    const user = await start();
    await user.type(search(), '9');
    expect(screen.getByText('No rooms match')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Show all' }));
    expect(search()).toHaveValue('');
    expect(titles()).toHaveLength(5);
  });
});

describe('rooms compact tiles', () => {
  const hotel = () =>
    rooms({
      unitStatus: { r2: { shower: { status: 'fix', by: 'Ann', at: '2026-11-01T10:00:00.000Z' } } },
      cleanings: { r10: [{ date: daysAgo(0), by: 'Bob' }] },
    });
  const view = () => screen.getByRole('group', { name: 'View' });
  const tile = (number: string) => screen.getByRole('button', { name: `Open room ${number}` });
  const toCompact = async (user: ReturnType<typeof userEvent.setup>) => {
    await screen.findByRole('heading', { level: 3, name: '2' });
    await user.click(within(view()).getByRole('button', { name: 'Compact tiles' }));
  };

  it('the toggle switches between full cards and tiles', async () => {
    mockApp('admin', hotel());
    const user = userEvent.setup();
    await renderApp();
    await toCompact(user);
    expect(within(view()).getByRole('button', { name: 'Compact tiles' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(screen.queryByRole('article')).toBeNull();
    expect(tile('10')).toBeInTheDocument();
    expect(tile('2')).toBeInTheDocument();

    await user.click(within(view()).getByRole('button', { name: 'Full cards' }));
    expect(screen.queryByRole('button', { name: 'Open room 2' })).toBeNull();
    expect(card('2')).toBeInTheDocument();
  });

  it('a tile shows the number, type and its unit status (no broom)', async () => {
    mockApp('admin', hotel());
    const user = userEvent.setup();
    await renderApp();
    await toCompact(user);

    const two = tile('2');
    expect(within(two).getByText('2')).toBeInTheDocument();
    expect(within(two).getByText('Double')).toBeInTheDocument();
    expect(within(two).getByRole('img', { name: 'Units: Needs fixing' })).toHaveClass(
      'text-status-red',
    );
    expect(within(two).getAllByRole('img')).toHaveLength(1);
    const ten = tile('10');
    expect(within(ten).getByRole('img', { name: 'Units: OK' })).toHaveClass('text-status-green');
    expect(within(ten).queryByRole('img', { name: 'Cleaned today · Bob' })).toBeNull();
  });

  it('no units → no wrench', async () => {
    mockApp('admin', { ...hotel(), roomUnits: [] });
    const user = userEvent.setup();
    await renderApp();
    await toCompact(user);
    expect(within(tile('2')).queryAllByRole('img')).toHaveLength(0);
  });

  it('one tile opens as a full card at a time; × turns it back into a tile', async () => {
    mockApp('admin', hotel());
    const user = userEvent.setup();
    await renderApp();
    await toCompact(user);

    await user.click(tile('2'));
    expect(card('2')).toHaveClass('col-span-full');
    expect(card('2')).toHaveClass('sm:max-w-xl');
    expect(tile('10')).toBeInTheDocument();
    expect(screen.getAllByRole('article')).toHaveLength(1);

    await user.click(tile('10'));
    expect(card('10')).toBeInTheDocument();
    expect(tile('2')).toBeInTheDocument();
    expect(screen.getAllByRole('article')).toHaveLength(1);

    await user.click(within(card('10')).getByRole('button', { name: 'Close room 10' }));
    expect(screen.queryByRole('article')).toBeNull();
    expect(tile('10')).toBeInTheDocument();
  });

  it('remembers the mode on this device', async () => {
    mockApp('admin', hotel());
    const user = userEvent.setup();
    const { unmount } = await renderApp();
    await toCompact(user);
    unmount();
    await renderApp();
    expect(await screen.findByRole('button', { name: 'Open room 2' })).toBeInTheDocument();
    expect(screen.queryByRole('article')).toBeNull();
  });
});

describe('inspection split view (desktop)', () => {
  beforeEach(() => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query === '(min-width: 1024px)',
      addEventListener() {},
      removeEventListener() {},
    }));
  });
  const tile = (number: string) => screen.getByRole('button', { name: `Open room ${number}` });
  const onlyCard = (number: string) => {
    expect(screen.getAllByRole('article')).toHaveLength(1);
    expect(card(number)).toBeInTheDocument();
  };

  it('every room is a tile and nothing is open; a tile opens its card on the right', async () => {
    mockApp('admin', rooms());
    const user = userEvent.setup();
    await renderApp();
    await screen.findByRole('button', { name: 'Open room 10' });
    expect(screen.queryByRole('article')).toBeNull();
    expect(screen.queryByRole('group', { name: 'View' })).toBeNull();

    await user.click(tile('10'));
    onlyCard('10');
    expect(tile('10')).toHaveAttribute('aria-current', 'true');
    expect(tile('2')).not.toHaveAttribute('aria-current');
    expect(tile('2').compareDocumentPosition(card('10'))).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });

  it('× and the title close the card', async () => {
    mockApp('admin', rooms());
    const user = userEvent.setup();
    await renderApp();
    await user.click(await screen.findByRole('button', { name: 'Open room 10' }));
    await user.click(within(card('10')).getByRole('button', { name: 'Close room 10' }));
    expect(screen.queryByRole('article')).toBeNull();

    await user.click(tile('10'));
    const title = within(card('10')).getByRole('heading', { level: 3, name: '10' });
    within(title).getByRole('button', { name: '10' }).focus();
    await user.keyboard('{Enter}');
    expect(screen.queryByRole('article')).toBeNull();
    expect(tile('10')).not.toHaveAttribute('aria-current');
  });

  it('clicking a tile switches the card and highlights that tile', async () => {
    mockApp('admin', rooms());
    const user = userEvent.setup();
    await renderApp();
    await user.click(await screen.findByRole('button', { name: 'Open room 10' }));
    await user.click(within(card('10')).getByRole('button', { name: 'Edit room 10' }));

    await user.click(tile('2'));
    onlyCard('2');
    expect(tile('2')).toHaveAttribute('aria-current', 'true');
    expect(tile('2')).toHaveClass('ring-primary');
    expect(tile('10')).not.toHaveAttribute('aria-current');
    // the other room's card starts fresh (not in edit mode)
    expect(within(card('2')).queryByRole('textbox', { name: 'Room number' })).toBeNull();
  });

  it('when the open room is filtered out, its card closes', async () => {
    mockApp('admin', rooms());
    const user = userEvent.setup();
    await renderApp();
    await user.click(await screen.findByRole('button', { name: 'Open room 10' }));
    const search = screen.getByRole('textbox', { name: 'Search rooms' });
    await user.type(search, '2');
    expect(screen.queryByRole('article')).toBeNull();
    await user.clear(search);
    expect(tile('10')).toBeInTheDocument();
    expect(screen.queryByRole('article')).toBeNull();
  });
});

describe('inspection title', () => {
  it.each([
    ['phone', false],
    ['desktop', true],
  ])("Inspection's and Status' title names the opened room: %s", async (_, desktop) => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query.includes('min-width') && desktop,
      addEventListener() {},
      removeEventListener() {},
    }));
    localStorage.setItem('rooms.view', JSON.stringify({ mode: 'compact' }));
    mockApp('admin', rooms());
    const user = userEvent.setup();
    await renderApp();
    const title = () => screen.getByRole('heading', { level: 1 }).textContent;
    const tile = (number: string) => screen.getByRole('button', { name: `Open room ${number}` });
    await screen.findByRole('button', { name: 'Hide all-green rooms' });

    expect(title()).toBe('Room statuses');
    await user.click(tile('10'));
    await waitFor(() => expect(title()).toBe('Inspection: 10'));

    if (desktop) {
      await user.click(tile('2'));
      expect(title()).toBe('Inspection: 2');
    } else {
      await user.click(screen.getByRole('button', { name: 'Close room 10' }));
      expect(title()).toBe('Room statuses');
      await user.click(tile('2'));
      expect(title()).toBe('Inspection: 2');
      // the full cards list has no opened room
      await user.click(screen.getByRole('button', { name: 'Full cards' }));
      expect(title()).toBe('Room statuses');
      await user.click(screen.getByRole('button', { name: 'Compact tiles' }));
      expect(title()).toBe('Inspection: 2');
    }

    // filtered away
    await user.type(screen.getByRole('textbox', { name: 'Search rooms' }), '99');
    expect(title()).toBe('Room statuses');
    await user.clear(screen.getByRole('textbox', { name: 'Search rooms' }));
    await user.click(tile('2'));

    await user.click(screen.getByRole('tab', { name: 'Status' }));
    expect(title()).toBe('Room statuses');
    await user.click(screen.getByRole('button', { name: 'Show green' }));
    await user.click(screen.getByRole('button', { name: 'Status of Bed in room 10' }));
    await waitFor(() => expect(title()).toBe('Status: 10'));
    await user.click(screen.getByRole('button', { name: 'Status of Bed in room 2' }));
    await waitFor(() => expect(title()).toBe('Status: 2'));
    await user.click(screen.getByRole('button', { name: 'Close room 2' }));
    expect(title()).toBe('Room statuses');
    // leave the app's router on the tab the next tests expect
    await user.click(screen.getByRole('tab', { name: 'Inspection' }));
  });
});

// Last: the App's router is created once per file and keeps the /counter it was redirected to.
describe('rooms tabs', () => {
  const tab = (name: string) => screen.getByRole('tab', { name });
  // the router is made when App is imported: a fresh one reads the URL set by the test
  beforeEach(() => vi.resetModules());

  it('/rooms opens the Status tab', async () => {
    window.history.replaceState(null, '', '/rooms');
    mockApp('admin', rooms());
    await renderApp();
    await screen.findByRole('tablist');
    expect(tab('Status')).toHaveAttribute('aria-selected', 'true');
    expect(tab('Inspection')).toHaveAttribute('aria-selected', 'false');
    expect(screen.queryByRole('article', { name: 'Room 2' })).not.toBeInTheDocument();
  });

  it('/rooms/inspection shows the cards', async () => {
    mockApp('admin', rooms());
    await renderApp();
    await screen.findByRole('article', { name: 'Room 2' });
    expect(tab('Inspection')).toHaveAttribute('aria-selected', 'true');
  });

  it('the tabs switch the URL, and back returns to the previous tab', async () => {
    window.history.replaceState(null, '', '/rooms');
    mockApp('admin', rooms());
    await renderApp();
    await userEvent.click(await screen.findByRole('tab', { name: 'Inspection' }));
    await waitFor(() => expect(window.location.pathname).toBe('/rooms/inspection'));
    expect(card('2')).toBeInTheDocument();
    await userEvent.click(tab('Status'));
    await waitFor(() => expect(window.location.pathname).toBe('/rooms'));
    window.history.back();
    await waitFor(() => expect(tab('Inspection')).toHaveAttribute('aria-selected', 'true'));
  });
});

describe('rooms page for a housekeeper', () => {
  it('a housekeeper opening /rooms is redirected, and has no Room statuses NAV entry', async () => {
    mockApp('housekeeper', rooms());
    await renderApp();
    expect(
      (await screen.findAllByRole('link', { name: 'General cleaning' })).length,
    ).toBeGreaterThan(0);
    await waitFor(() => expect(window.location.pathname).toBe('/counter'));
    expect(screen.queryByRole('link', { name: 'Room statuses' })).toBeNull();
  });
});
