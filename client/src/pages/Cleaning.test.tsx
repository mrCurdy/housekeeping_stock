import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { addDays, formatDate, type StockData } from '@app/shared';
import { mockApp, stockFixture, today } from '@/test/fixtures';
import { installShims } from '@/test/render';

const daysAgo = (n: number) => formatDate(addDays(new Date(), -n));

/** 101 cleaned today, 102 30 days ago (red with the default thresholds), 205 never, 2 yesterday. */
const hotel = (extra: Partial<StockData> = {}) =>
  stockFixture({
    rooms: [
      { id: 'r101', number: '101', type: 'dbl' },
      { id: 'r102', number: '102' },
      { id: 'r205', number: '205' },
      { id: 'r2', number: '2', type: 'dbl' },
    ],
    roomTypes: [{ id: 'dbl', name: 'Double' }],
    cleanings: {
      r101: [{ date: today, by: 'Ann' }],
      r102: [
        { date: daysAgo(30), by: 'Mari' },
        { date: daysAgo(40), by: 'Bob' },
      ],
      r2: [{ date: daysAgo(1), by: 'Eve' }],
    },
    ...extra,
  });

beforeEach(() => {
  installShims();
  window.history.replaceState(null, '', '/cleaning');
  localStorage.clear();
});
afterEach(() => vi.unstubAllGlobals());

const renderApp = async () => {
  const { default: App } = await import('../App');
  return render(<App />);
};

const tile = (number: string) =>
  screen.getByRole('button', { name: new RegExp(`^Room ${number}: `) });
/** The tiles' room numbers in screen order. */
const order = () =>
  screen
    .getAllByRole('button', { name: /^Room \S+: / })
    .map((b) => /^Room (\S+):/.exec(b.getAttribute('aria-label') ?? '')![1]);

const loaded = () => screen.findByRole('button', { name: /^Room 101: / });

describe('cleaning page', () => {
  it('tiles show the number and the coloured days since the latest cleaning', async () => {
    mockApp('admin', hotel());
    await renderApp();
    await loaded();

    const t101 = tile('101');
    expect(t101).toHaveAccessibleName('Room 101: Cleaned today · Ann');
    expect(within(t101).getByText('101')).toBeInTheDocument();
    expect(within(t101).getByText('0')).toHaveClass('text-status-green');
    expect(t101).toHaveClass('border-status-green/45');

    const t102 = tile('102');
    expect(t102).toHaveAccessibleName('Room 102: Cleaned 30 days ago · Mari');
    expect(within(t102).getByText('30')).toHaveClass('text-status-red');
    expect(t102).toHaveClass('border-status-red/45');

    const t205 = tile('205');
    expect(t205).toHaveAccessibleName('Room 205: No general cleaning yet');
    expect(within(t205).getByText('—')).toHaveClass('text-status-red');
  });

  it('dirty first puts never-cleaned on top, then most days, inside each level; pressing it again restores level order', async () => {
    mockApp('admin', hotel());
    const user = userEvent.setup();
    await renderApp();
    await loaded();
    expect(order()).toEqual(['101', '102', '2', '205']);

    const dirty = screen.getByRole('button', { name: 'Dirty first' });
    await user.click(dirty);
    expect(dirty).toHaveAttribute('aria-pressed', 'true');
    expect(order()).toEqual(['102', '101', '205', '2']);
    // a block per level, tiles of one fixed size
    const blocks = document.querySelectorAll('[data-level]');
    expect(blocks).toHaveLength(2);
    expect(blocks[0]).toContainElement(tile('101'));
    expect(blocks[0]).not.toContainElement(tile('205'));
    expect(blocks[1]).toHaveClass('grid-cols-[repeat(auto-fill,4.5rem)]');

    await user.click(dirty);
    expect(order()).toEqual(['101', '102', '2', '205']);
  });

  it('remembers dirty first and the level on this device', async () => {
    mockApp('admin', hotel());
    const user = userEvent.setup();
    const { unmount } = await renderApp();
    await loaded();
    await user.click(screen.getByRole('button', { name: 'Dirty first' }));
    await user.click(screen.getByRole('button', { name: '1' }));
    unmount();
    await renderApp();
    await loaded();
    expect(order()).toEqual(['102', '101']);
    expect(screen.getByRole('button', { name: 'Dirty first' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  it('the search and the filter bar share a row', async () => {
    mockApp('admin', hotel());
    await renderApp();
    await loaded();

    const row = screen.getByRole('button', { name: 'Dirty first' }).parentElement!.parentElement!;
    expect(row).toContainElement(screen.getByRole('textbox', { name: 'Search rooms' }));
    expect(row).not.toContainElement(tile('101'));
    expect(row).toHaveClass('sm:flex-row');
  });

  it('level buttons and search filter; no match → Show all', async () => {
    mockApp('admin', hotel());
    const user = userEvent.setup();
    await renderApp();
    await loaded();

    await user.click(screen.getByRole('button', { name: '2' }));
    expect(order()).toEqual(['2', '205']);

    // a search looks across every level
    await user.type(screen.getByRole('textbox', { name: 'Search rooms' }), '10');
    expect(order()).toEqual(['101', '102']);
    await user.clear(screen.getByRole('textbox', { name: 'Search rooms' }));
    await user.type(screen.getByRole('textbox', { name: 'Search rooms' }), 'dou');
    expect(screen.getByText('No rooms match')).toBeInTheDocument(); // types don't match

    await user.clear(screen.getByRole('textbox', { name: 'Search rooms' }));
    await user.type(screen.getByRole('textbox', { name: 'Search rooms' }), '9');
    expect(screen.getByText('No rooms match')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Show all' }));
    expect(order()).toEqual(['101', '102', '2', '205']);
    expect(screen.getByRole('textbox', { name: 'Search rooms' })).toHaveValue('');
  });

  it('a tile opens a dialog with the latest cleaning and the history; Cleaned today registers it and salutes', async () => {
    const fetch = mockApp('admin', hotel(), (method, path, body) =>
      method === 'POST' && path === '/rooms/r102/cleanings'
        ? {
            status: 201,
            body: {
              cleanings: [
                body,
                { date: daysAgo(30), by: 'Mari' },
                { date: daysAgo(40), by: 'Bob' },
              ],
              notes: [],
            },
          }
        : undefined,
    );
    const user = userEvent.setup();
    await renderApp();
    await loaded();

    await user.click(tile('102'));
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByRole('heading', { name: 'Room 102' })).toBeInTheDocument();
    expect(within(dialog).getByText('Cleaned 30 days ago · Mari')).toBeInTheDocument();
    const history = within(dialog).getByRole('list', { name: 'Cleaning history' });
    expect(within(history).getAllByRole('listitem')).toHaveLength(2);
    expect(within(history).getAllByRole('listitem')[0]).toHaveTextContent('Mari');

    const name = within(dialog).getByRole('textbox', { name: 'Your name' });
    const confirm = within(dialog).getByRole('button', { name: 'Cleaned today' });
    expect(name).toHaveValue('');
    expect(confirm).toBeDisabled();
    await user.type(name, '  Kati ');
    expect(document.querySelector('.salute')).toBeNull();
    await user.click(confirm);
    expect(document.querySelector('.salute')).not.toBeNull();

    await waitFor(() =>
      expect(fetch).toHaveBeenCalledWith(
        '/api/rooms/r102/cleanings',
        expect.objectContaining({ method: 'POST' }),
      ),
    );
    const call = fetch.mock.calls.find(([url]) => url === '/api/rooms/r102/cleanings')!;
    expect(JSON.parse(String(call[1]?.body))).toEqual({ date: today, by: 'Kati' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(tile('102')).toHaveAccessibleName('Room 102: Cleaned today · Kati');
    expect(within(tile('102')).getByText('0')).toHaveClass('text-status-green');

    // the name is remembered for the next dialog
    await user.click(tile('205'));
    expect(within(screen.getByRole('dialog')).getByText('No general cleaning yet')).toBeVisible();
    expect(screen.getByRole('textbox', { name: 'Your name' })).toHaveValue('Kati');
  });

  it('Choose date registers a cleaning on the picked day, without the salute; no future days', async () => {
    const fetch = mockApp('admin', hotel(), (method, path, body) =>
      method === 'POST' && path === '/rooms/r102/cleanings'
        ? { status: 201, body: { cleanings: [body, { date: daysAgo(30), by: 'Mari' }], notes: [] } }
        : undefined,
    );
    const user = userEvent.setup();
    await renderApp();
    await loaded();

    await user.click(tile('102'));
    const choose = screen.getByRole('button', { name: 'Choose date' });
    expect(choose).toBeDisabled();
    await user.type(screen.getByRole('textbox', { name: 'Your name' }), 'Kati');
    await user.click(choose);

    const picker = screen.getByRole('dialog');
    expect(
      within(picker).getByRole('heading', { name: 'When was room 102 cleaned?' }),
    ).toBeInTheDocument();
    const date = within(picker).getByLabelText('Cleaning date');
    expect(date).toHaveAttribute('max', today);
    const mark = within(picker).getByRole('button', { name: 'Mark cleaned' });
    fireEvent.change(date, { target: { value: formatDate(addDays(new Date(), 1)) } });
    expect(mark).toBeDisabled();
    fireEvent.change(date, { target: { value: daysAgo(5) } });
    await user.click(mark);

    await waitFor(() =>
      expect(fetch).toHaveBeenCalledWith(
        '/api/rooms/r102/cleanings',
        expect.objectContaining({ method: 'POST' }),
      ),
    );
    const call = fetch.mock.calls.find(([url]) => url === '/api/rooms/r102/cleanings')!;
    expect(JSON.parse(String(call[1]?.body))).toEqual({ date: daysAgo(5), by: 'Kati' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.querySelector('.salute')).toBeNull();
    expect(tile('102')).toHaveAccessibleName('Room 102: Cleaned 5 days ago · Kati');
  });

  it('Back from the date picker returns to the room dialog and sends nothing', async () => {
    const fetch = mockApp('admin', hotel());
    const user = userEvent.setup();
    await renderApp();
    await loaded();
    await user.click(tile('205'));
    await user.type(screen.getByRole('textbox', { name: 'Your name' }), 'Kati');
    await user.type(screen.getByRole('textbox', { name: 'Note' }), 'Window stuck');
    await user.click(screen.getByRole('button', { name: 'Choose date' }));
    await user.click(screen.getByRole('button', { name: 'Back' }));
    expect(screen.getByRole('heading', { name: 'Room 205' })).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Your name' })).toHaveValue('Kati');
    expect(screen.getByRole('textbox', { name: 'Note' })).toHaveValue('Window stuck');
    expect(fetch.mock.calls.some(([, init]) => init?.method === 'POST')).toBe(false);
  });

  it('Cancel sends nothing', async () => {
    const fetch = mockApp('admin', hotel());
    const user = userEvent.setup();
    await renderApp();
    await loaded();
    await user.click(tile('205'));
    await user.type(screen.getByRole('textbox', { name: 'Your name' }), 'Kati');
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(fetch.mock.calls.some(([, init]) => init?.method === 'POST')).toBe(false);
    expect(tile('205')).toHaveAccessibleName('Room 205: No general cleaning yet');
    expect(document.querySelector('.salute')).toBeNull();
  });

  it('a note is sent with the cleaning; the notes show below the buttons, newest first', async () => {
    const old = [
      { id: 'n2', date: daysAgo(30), by: 'Mari', text: 'Lamp broken' },
      { id: 'n1', date: daysAgo(40), by: 'Bob', text: 'Stain on the carpet' },
    ];
    const fetch = mockApp('housekeeper', hotel({ roomNotes: { r102: old } }), (method, path) =>
      method === 'POST' && path === '/rooms/r102/cleanings'
        ? {
            status: 201,
            body: {
              cleanings: [{ date: today, by: 'Kati' }],
              notes: [{ id: 'n3', date: today, by: 'Kati', text: 'Curtain torn' }, ...old],
            },
          }
        : undefined,
    );
    const user = userEvent.setup();
    await renderApp();
    await loaded();

    await user.click(tile('102'));
    const dialog = screen.getByRole('dialog');
    const notes = within(dialog).getByRole('region', { name: 'Notes' });
    const confirm = within(dialog).getByRole('button', { name: 'Cleaned today' });
    // below the buttons
    expect(confirm.compareDocumentPosition(notes) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const items = within(notes).getAllByRole('listitem');
    expect(items.map((li) => li.textContent)).toEqual([
      expect.stringContaining('Lamp broken'),
      expect.stringContaining('Stain on the carpet'),
    ]);
    expect(items[0]).toHaveTextContent('Mari');
    // only the admin edits or deletes
    expect(within(notes).queryByRole('button', { name: 'Edit note' })).toBeNull();

    await user.type(within(dialog).getByRole('textbox', { name: 'Your name' }), 'Kati');
    await user.type(within(dialog).getByRole('textbox', { name: 'Note' }), ' Curtain torn ');
    await user.click(confirm);
    await waitFor(() =>
      expect(fetch.mock.calls.some(([url]) => url === '/api/rooms/r102/cleanings')).toBe(true),
    );
    const call = fetch.mock.calls.find(([url]) => url === '/api/rooms/r102/cleanings')!;
    expect(JSON.parse(String(call[1]?.body))).toEqual({
      date: today,
      by: 'Kati',
      note: 'Curtain torn',
    });

    // the next time the room is opened, the new note is on top
    await user.click(tile('102'));
    const next = within(screen.getByRole('dialog')).getByRole('region', { name: 'Notes' });
    await waitFor(() => expect(within(next).getAllByRole('listitem')).toHaveLength(3));
    expect(within(next).getAllByRole('listitem')[0]).toHaveTextContent('Curtain torn');
    expect(screen.getByRole('textbox', { name: 'Note' })).toHaveValue('');
  });

  it('Add note saves a note on its own: no cleaning, the dialog stays open', async () => {
    const old = [{ id: 'n1', date: daysAgo(30), by: 'Mari', text: 'Lamp broken' }];
    const fetch = mockApp('housekeeper', hotel({ roomNotes: { r102: old } }), (method, path) =>
      method === 'POST' && path === '/rooms/r102/notes'
        ? {
            status: 201,
            body: [{ id: 'n2', date: today, by: 'Kati', text: 'Window stuck' }, ...old],
          }
        : undefined,
    );
    const user = userEvent.setup();
    await renderApp();
    await loaded();

    await user.click(tile('102'));
    const dialog = screen.getByRole('dialog');
    const add = within(dialog).getByRole('button', { name: 'Add note' });
    const name = within(dialog).getByRole('textbox', { name: 'Your name' });
    await user.clear(name);
    await user.type(within(dialog).getByRole('textbox', { name: 'Note' }), ' Window stuck ');
    // needs a name
    expect(add).toBeDisabled();
    await user.type(name, 'Kati');
    await user.click(add);

    await waitFor(() =>
      expect(fetch.mock.calls.some(([url]) => url === '/api/rooms/r102/notes')).toBe(true),
    );
    const call = fetch.mock.calls.find(([url]) => url === '/api/rooms/r102/notes')!;
    expect(JSON.parse(String(call[1]?.body))).toEqual({ by: 'Kati', text: 'Window stuck' });
    expect(fetch.mock.calls.some(([url]) => String(url).endsWith('/cleanings'))).toBe(false);

    expect(screen.getByRole('dialog')).toBe(dialog);
    expect(within(dialog).getByRole('textbox', { name: 'Note' })).toHaveValue('');
    const notes = within(dialog).getByRole('region', { name: 'Notes' });
    await waitFor(() => expect(within(notes).getAllByRole('listitem')).toHaveLength(2));
    expect(within(notes).getAllByRole('listitem')[0]).toHaveTextContent('Window stuck');
    expect(within(dialog).getByRole('button', { name: 'Add note' })).toBeDisabled();
    expect(document.querySelector('.salute')).toBeNull();
  });

  it('Choose date keeps the note and saves it on the picked day', async () => {
    const fetch = mockApp('admin', hotel(), (method, path, body) =>
      method === 'POST' && path === '/rooms/r205/cleanings'
        ? { status: 201, body: { cleanings: [body], notes: [] } }
        : undefined,
    );
    const user = userEvent.setup();
    await renderApp();
    await loaded();
    await user.click(tile('205'));
    await user.type(screen.getByRole('textbox', { name: 'Your name' }), 'Kati');
    await user.type(screen.getByRole('textbox', { name: 'Note' }), 'Window stuck');
    await user.click(screen.getByRole('button', { name: 'Choose date' }));
    fireEvent.change(screen.getByLabelText('Cleaning date'), { target: { value: daysAgo(2) } });
    await user.click(screen.getByRole('button', { name: 'Mark cleaned' }));
    await waitFor(() =>
      expect(fetch.mock.calls.some(([url]) => url === '/api/rooms/r205/cleanings')).toBe(true),
    );
    const call = fetch.mock.calls.find(([url]) => url === '/api/rooms/r205/cleanings')!;
    expect(JSON.parse(String(call[1]?.body))).toEqual({
      date: daysAgo(2),
      by: 'Kati',
      note: 'Window stuck',
    });
  });

  it('the admin edits a note in place and deletes one after a confirm', async () => {
    const notes = [
      { id: 'n2', date: daysAgo(30), by: 'Mari', text: 'Lamp broken' },
      { id: 'n1', date: daysAgo(40), by: 'Bob', text: 'Stain on the carpet' },
    ];
    const fetch = mockApp('admin', hotel({ roomNotes: { r102: notes } }), (method, path) =>
      method === 'PATCH' && path === '/room-notes/n2'
        ? { status: 200, body: { ...notes[0], text: 'Lamp fixed' } }
        : method === 'DELETE' && path === '/room-notes/n1'
          ? { status: 204 }
          : undefined,
    );
    const user = userEvent.setup();
    await renderApp();
    await loaded();
    await user.click(tile('102'));
    const region = () =>
      within(screen.getAllByRole('dialog')[0]!).getByRole('region', { name: 'Notes' });

    await user.click(within(region()).getAllByRole('button', { name: 'Edit note' })[0]!);
    const field = within(region()).getByRole('textbox', { name: 'Edit note' });
    await user.clear(field);
    await user.type(field, 'Lamp fixed');
    await user.click(within(region()).getByRole('button', { name: 'Save' }));
    expect(within(region()).getByText('Lamp fixed')).toBeInTheDocument();
    await waitFor(() =>
      expect(fetch).toHaveBeenCalledWith(
        '/api/room-notes/n2',
        expect.objectContaining({ method: 'PATCH', body: JSON.stringify({ text: 'Lamp fixed' }) }),
      ),
    );

    await user.click(within(region()).getAllByRole('button', { name: 'Delete note' })[1]!);
    await user.click(await screen.findByRole('button', { name: 'Remove' }));
    await waitFor(() => expect(within(region()).getAllByRole('listitem')).toHaveLength(1));
    expect(fetch).toHaveBeenCalledWith(
      '/api/room-notes/n1',
      expect.objectContaining({ method: 'DELETE' }),
    );
  });

  it('the admin clears a room history after confirming; Cancel sends nothing', async () => {
    const user = userEvent.setup();
    const roomNotes = { r102: [{ id: 'n1', date: today, by: 'Mari', text: 'Lamp' }] };
    const fetch = mockApp('admin', hotel({ roomNotes }));
    await renderApp();
    await loaded();
    const clear = () => screen.queryByRole('button', { name: 'Clear history' });
    const deleted = () => fetch.mock.calls.filter(([, init]) => init?.method === 'DELETE');

    await user.click(tile('205'));
    expect(clear()).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Cancel' }));

    await user.click(tile('102'));
    await user.click(clear()!);
    expect(screen.getByText('This deletes the cleaning history of room 102.')).toBeInTheDocument();
    await user.click(screen.getAllByRole('button', { name: 'Cancel' }).at(-1)!);
    expect(clear()).toBeInTheDocument();
    expect(deleted()).toHaveLength(0);

    await user.click(clear()!);
    await user.click(screen.getByRole('button', { name: 'Clear' }));
    await waitFor(() => expect(clear()).toBeNull());
    const dialog = within(screen.getByRole('dialog'));
    expect(dialog.getByText('No general cleaning yet')).toBeInTheDocument();
    expect(dialog.getByText('Lamp')).toBeInTheDocument();
    expect(deleted().map(([url]) => url)).toEqual(['/api/rooms/r102/cleanings']);
  });

  it('no rooms: the admin gets a Settings link', async () => {
    mockApp('admin', hotel({ rooms: [], cleanings: {} }));
    await renderApp();
    expect(await screen.findByText('No rooms yet')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open Settings' })).toBeInTheDocument();
  });
});

describe('cleaning page for a housekeeper', () => {
  it('a housekeeper gets no Clear history button', async () => {
    const user = userEvent.setup();
    mockApp('housekeeper', hotel());
    await renderApp();
    await loaded();
    await user.click(tile('102'));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Clear history' })).toBeNull();
  });

  it('a housekeeper sees the page and its NAV entry, but no Room statuses', async () => {
    mockApp('housekeeper', hotel());
    await renderApp();
    await loaded();
    expect(window.location.pathname).toBe('/cleaning');
    expect(screen.getAllByRole('link', { name: 'General cleaning' }).length).toBeGreaterThan(0);
    expect(screen.queryByRole('link', { name: 'Room statuses' })).toBeNull();
  });

  it('no rooms: a housekeeper is told to ask the admin', async () => {
    mockApp('housekeeper', hotel({ rooms: [], cleanings: {} }));
    await renderApp();
    expect(await screen.findByText('No rooms yet')).toBeInTheDocument();
    expect(screen.getByText('Ask the admin to set this up.')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Open Settings' })).toBeNull();
  });
});
