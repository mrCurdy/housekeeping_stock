import { addDays, formatDate, parseDateLocal, type TaskTemplate } from '@app/shared';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mockApp, stockFixture, today } from '@/test/fixtures';

type Route = NonNullable<Parameters<typeof mockApp>[2]>;

const RECEPTION: TaskTemplate = {
  id: 't1',
  title: 'Reception cleaning',
  description: 'Desk and floor',
  minutes: 15,
  points: 15,
};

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
  vi.resetModules();
});
afterEach(() => vi.unstubAllGlobals());

/** Opens the Plan tab as the admin with these library tasks. */
async function open(templates: TaskTemplate[], route?: Route) {
  window.history.replaceState(null, '', '/team');
  const team = { members: [], templates, days: {}, schedule: {} };
  const fetch = mockApp('admin', stockFixture({ team }), route);
  const { default: App } = await import('../../App');
  render(<App />);
  await screen.findByRole('tablist');
  return fetch;
}

const sent = (fetch: ReturnType<typeof mockApp>, method: string, path: string) =>
  fetch.mock.calls.find(([url, init]) => url === `/api${path}` && init?.method === method);
const bodyOf = (call: ReturnType<typeof sent>) => JSON.parse(call![1]!.body as string) as unknown;

async function newTask() {
  await userEvent.setup().click(await screen.findByRole('button', { name: 'New task' }));
  return screen.findByRole('dialog');
}

describe('Task library', () => {
  it('empty state', async () => {
    await open([]);
    expect(await screen.findByText('No tasks in the library yet.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'New task' })).toBeInTheDocument();
  });

  it('a long library title wraps (line-clamp-2, not truncate)', async () => {
    await open([{ ...RECEPTION, title: 'A very long library task title that must wrap' }]);
    const title = await screen.findByText('A very long library task title that must wrap');
    expect(title.className).toContain('line-clamp-2');
    expect(title.className).not.toContain('truncate');
  });

  it('shows cards in order, draggable with the template id', async () => {
    await open([
      RECEPTION,
      {
        id: 't2',
        title: 'Deep clean spa',
        description: '',
        minutes: 60,
        points: 90,
        special: true,
      },
    ]);
    const list = await screen.findByRole('list', { name: 'Library' });
    const cards = within(list).getAllByRole('listitem');
    expect(cards.map((c) => within(c).getByRole('heading').textContent)).toEqual([
      'Reception cleaning',
      'Deep clean spa ⭐',
    ]);
    expect(within(cards[0]!).getByText('15 min')).toBeInTheDocument();
    expect(within(cards[0]!).getByText('15 pts')).toBeInTheDocument();
    expect(within(cards[0]!).getByText('Desk and floor')).toBeInTheDocument();
    expect(within(cards[1]!).getByText('90 pts')).toBeInTheDocument();
    expect(cards[0]).toHaveAttribute('draggable', 'true');
  });

  it('search filters by title and description; clear restores; no-match text', async () => {
    await open([
      RECEPTION,
      { id: 't2', title: 'Spa', description: 'Sauna and pool', minutes: 60, points: 60 },
      { id: 't3', title: 'Café terrace', description: '', minutes: 20, points: 20 },
    ]);
    const user = userEvent.setup();
    const list = await screen.findByRole('list', { name: 'Library' });
    const titles = () =>
      within(list)
        .queryAllByRole('heading')
        .map((h) => h.textContent);
    const search = screen.getByRole('textbox', { name: 'Search tasks' });
    await user.type(search, 'SAUNA');
    expect(titles()).toEqual(['Spa']);
    await user.clear(search);
    await user.type(search, 'cafe');
    expect(titles()).toEqual(['Café terrace']);
    await user.click(screen.getByRole('button', { name: 'Clear search' }));
    expect(search).toHaveValue('');
    expect(titles()).toEqual(['Reception cleaning', 'Spa', 'Café terrace']);
    await user.type(search, 'zzz');
    expect(screen.getByText('No tasks match')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Spa' })).not.toBeInTheDocument();
  });

  it('the task dialog has no Move up/Move down buttons', async () => {
    await open([RECEPTION]);
    await userEvent
      .setup()
      .click(await screen.findByRole('button', { name: 'Edit Reception cleaning' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByRole('button', { name: 'Save' })).toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: 'Move up' })).toBeNull();
    expect(within(dialog).queryByRole('button', { name: 'Move down' })).toBeNull();
  });

  it('points follow minutes until edited; special adds 50 %', async () => {
    await open([]);
    const dialog = await newTask();
    const user = userEvent.setup();
    const minutes = within(dialog).getByLabelText('Minutes');
    const points = within(dialog).getByLabelText('Points');
    await user.clear(minutes);
    await user.type(minutes, '35');
    expect(points).toHaveValue(35);
    await user.click(within(dialog).getByRole('switch', { name: 'Special task ⭐' }));
    expect(points).toHaveValue(53);

    await user.clear(points);
    await user.type(points, '40');
    await user.clear(minutes);
    await user.type(minutes, '60');
    expect(points).toHaveValue(40);
    expect(within(dialog).getByText('Suggested: 90')).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Use suggested' }));
    expect(points).toHaveValue(90);
  });

  it('create sends POST /team/templates with the fields', async () => {
    const fetch = await open([], (method, path) =>
      method === 'POST' && path === '/team/templates'
        ? {
            status: 201,
            body: {
              id: 't9',
              title: 'Room check-in cleaning',
              description: 'Full room',
              minutes: 35,
              points: 35,
            },
          }
        : undefined,
    );
    const dialog = await newTask();
    const user = userEvent.setup();
    await user.type(within(dialog).getByLabelText('Title'), 'Room check-in cleaning');
    await user.type(within(dialog).getByLabelText('Description'), 'Full room');
    await user.clear(within(dialog).getByLabelText('Minutes'));
    await user.type(within(dialog).getByLabelText('Minutes'), '35');
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));

    expect(await screen.findByRole('heading', { name: 'Room check-in cleaning' })).toBeVisible();
    expect(bodyOf(sent(fetch, 'POST', '/team/templates'))).toEqual({
      title: 'Room check-in cleaning',
      description: 'Full room',
      minutes: 35,
      points: 35,
      special: false,
      single: false,
      lang: 'en',
    });
  });

  it('the toggle saves single', async () => {
    const fetch = await open([], (method, path) =>
      method === 'POST' && path === '/team/templates'
        ? {
            status: 201,
            body: {
              id: 't9',
              title: 'Minibar',
              description: '',
              minutes: 10,
              points: 10,
              single: true,
            },
          }
        : undefined,
    );
    const dialog = await newTask();
    const user = userEvent.setup();
    await user.type(within(dialog).getByLabelText('Title'), 'Minibar');
    await user.clear(within(dialog).getByLabelText('Minutes'));
    await user.type(within(dialog).getByLabelText('Minutes'), '10');
    const toggle = within(dialog).getByRole('switch', { name: 'One per card' });
    expect(toggle).not.toBeChecked();
    expect(within(dialog).getByText('Each copy is its own card, no quantity.')).toBeInTheDocument();
    await user.click(toggle);
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));
    await screen.findByRole('heading', { name: 'Minibar' });
    expect(bodyOf(sent(fetch, 'POST', '/team/templates'))).toMatchObject({ single: true });
  });

  it('edit and delete (confirm) send PATCH/DELETE', async () => {
    const fetch = await open([RECEPTION]);
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Edit Reception cleaning' }));
    const dialog = await screen.findByRole('dialog');
    const title = within(dialog).getByLabelText('Title');
    await user.clear(title);
    await user.type(title, 'Lobby cleaning');
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));
    expect(await screen.findByRole('heading', { name: 'Lobby cleaning' })).toBeInTheDocument();
    // #199: only the changed field
    expect(bodyOf(sent(fetch, 'PATCH', '/team/templates/t1'))).toEqual({
      title: 'Lobby cleaning',
      lang: 'en',
    });

    await user.click(screen.getByRole('button', { name: 'Edit Lobby cleaning' }));
    const editor = await screen.findByRole('dialog');
    await user.click(within(editor).getByRole('button', { name: 'Delete Lobby cleaning' }));
    const confirm = (await screen.findAllByRole('dialog')).at(-1)!;
    await user.click(within(confirm).getByRole('button', { name: 'Delete' }));
    expect(await screen.findByText('No tasks in the library yet.')).toBeInTheDocument();
    expect(sent(fetch, 'DELETE', '/team/templates/t1')).toBeDefined();
  });

  it('a library card has no delete button', async () => {
    await open([RECEPTION]);
    await screen.findByRole('button', { name: 'Edit Reception cleaning' });
    expect(screen.queryByRole('button', { name: 'Delete Reception cleaning' })).toBeNull();
  });

  it("the task editor's trash asks to confirm, removes the task and closes", async () => {
    const fetch = await open([RECEPTION]);
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Edit Reception cleaning' }));
    const editor = await screen.findByRole('dialog');
    await user.click(within(editor).getByRole('button', { name: 'Delete Reception cleaning' }));
    const confirm = (await screen.findAllByRole('dialog')).at(-1)!;
    await user.click(within(confirm).getByRole('button', { name: 'Cancel' }));
    expect(sent(fetch, 'DELETE', '/team/templates/t1')).toBeUndefined();
    expect(screen.getByLabelText('Title')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Delete Reception cleaning' }));
    const again = (await screen.findAllByRole('dialog')).at(-1)!;
    await user.click(within(again).getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(screen.queryByLabelText('Title')).toBeNull());
    expect(sent(fetch, 'DELETE', '/team/templates/t1')).toBeDefined();
  });

  it('the new-task editor and the General cleaning editor have no trash button', async () => {
    await open([{ ...RECEPTION, kind: 'cleaning' }]);
    const user = userEvent.setup();
    const dialog = await newTask();
    expect(within(dialog).queryByRole('button', { name: /^Delete/ })).toBeNull();
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await user.click(await screen.findByRole('button', { name: 'Edit Reception cleaning' }));
    expect(
      within(await screen.findByRole('dialog')).queryByRole('button', { name: /^Delete/ }),
    ).toBeNull();
  });

  /** The server's reply to POST without `count`: one copy. */
  const copies: Route = (method, path) => {
    if (method === 'POST' && path === `/team/days/${today}/tasks`)
      return { status: 201, body: { ...RECEPTION, id: 'n0', templateId: 't1' } };
  };

  it('+ on a library card adds one copy at once (POST without count), no popover', async () => {
    const fetch = await open([RECEPTION], copies);
    const button = screen.getByRole('button', { name: 'Add Reception cleaning to day' });
    expect(button).not.toHaveAttribute('aria-expanded');
    await userEvent.setup().click(button);
    expect(screen.queryByRole('spinbutton', { name: 'How many?' })).not.toBeInTheDocument();
    const day = screen.getByRole('region', { name: 'Day' });
    await waitFor(() =>
      expect(within(day).getByRole('heading', { name: 'Reception cleaning' })).toBeInTheDocument(),
    );
    expect(bodyOf(sent(fetch, 'POST', `/team/days/${today}/tasks`))).toEqual({ templateId: 't1' });
  });
});

describe('Task library: titles in several languages (#055)', () => {
  it('an untranslated task title is marked for the admin', async () => {
    await open([
      { ...RECEPTION, titles: { et: 'Vastuvõtt' } },
      { ...RECEPTION, id: 't2', title: 'Mop', titles: { en: 'Mop floors' }, description: '' },
    ]);
    const missing = await screen.findByText('Reception cleaning');
    expect(missing).toHaveClass('text-untranslated');
    expect(missing).toHaveAttribute('title', expect.stringMatching(/.+/));
    const own = screen.getByText('Mop floors');
    expect(own).not.toHaveClass('text-untranslated');
  });

  it('editing a title sends the UI language', async () => {
    const fetch = await open([RECEPTION]);
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: /Edit.*Reception cleaning/ }));
    const dialog = await screen.findByRole('dialog');
    const input = within(dialog).getAllByRole('textbox')[0]!;
    await user.clear(input);
    await user.type(input, 'Front desk');
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(sent(fetch, 'PATCH', '/team/templates/t1')).toBeTruthy());
    expect(bodyOf(sent(fetch, 'PATCH', '/team/templates/t1'))).toMatchObject({
      title: 'Front desk',
      lang: 'en',
    });
    expect(await screen.findByText('Front desk')).toBeInTheDocument();
  });
});

describe('Last-done tracking (#069)', () => {
  const back = (n: number) => formatDate(addDays(parseDateLocal(today), -n));
  const team = (every?: number) => ({
    members: [{ id: 'm2', name: 'Maria' }],
    templates: [{ ...RECEPTION, ...(every && { everyDays: every }) }],
    days: {
      [back(5)]: [
        {
          id: 'd1',
          title: 'Reception cleaning',
          description: '',
          minutes: 15,
          points: 15,
          templateId: 't1',
          memberId: 'm2',
          doneAt: '2026-01-01T10:00:00.000Z',
        },
      ],
    },
    schedule: {},
  });

  it('the task dialog turns on last-done tracking with every N days', async () => {
    const fetch = await open([RECEPTION]);
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Edit Reception cleaning' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).queryByLabelText('Should be done every (days)')).toBeNull();
    await user.click(within(dialog).getByRole('switch', { name: 'Show when it was last done' }));
    const every = within(dialog).getByLabelText('Should be done every (days)');
    expect(every).toHaveValue(7);
    await user.clear(every);
    await user.type(every, '3');
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(sent(fetch, 'PATCH', '/team/templates/t1')).toBeTruthy());
    expect(bodyOf(sent(fetch, 'PATCH', '/team/templates/t1'))).toMatchObject({ everyDays: 3 });
  });

  it('turning tracking off clears everyDays', async () => {
    const fetch = await open([{ ...RECEPTION, everyDays: 3 }]);
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Edit Reception cleaning' }));
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('switch', { name: 'Show when it was last done' }));
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(sent(fetch, 'PATCH', '/team/templates/t1')).toBeTruthy());
    expect(bodyOf(sent(fetch, 'PATCH', '/team/templates/t1'))).toMatchObject({ everyDays: null });
  });

  it("a tracked task's library card shows days since its last done copy and who", async () => {
    window.history.replaceState(null, '', '/team');
    mockApp('admin', stockFixture({ team: team(3) }));
    const { default: App } = await import('../../App');
    render(<App />);
    const list = await screen.findByRole('list', { name: 'Library' });
    const card = within(list).getAllByRole('listitem')[0]!;
    expect(within(card).getByText('Done 5 days ago · Maria')).toBeInTheDocument();
    expect(within(card).getByText('5')).toHaveClass('text-status-red');
  });

  it('an untracked task shows no badge', async () => {
    window.history.replaceState(null, '', '/team');
    mockApp('admin', stockFixture({ team: team() }));
    const { default: App } = await import('../../App');
    render(<App />);
    const list = await screen.findByRole('list', { name: 'Library' });
    expect(within(list).queryByText(/Done .* ago|Never done/)).toBeNull();
  });

  it("the edit button shares the title's row", async () => {
    await open([RECEPTION]);
    const list = await screen.findByRole('list', { name: 'Library' });
    const card = within(list).getAllByRole('listitem')[0]!;
    const edit = within(card).getByRole('button', { name: /Edit/ });
    const heading = within(card).getByRole('heading');
    expect(edit.parentElement!.contains(heading)).toBe(true);
    expect(heading.contains(edit)).toBe(false);
  });

  it('the add button is on the last row: the meta row, or the description row when there is one', async () => {
    await open([RECEPTION]);
    const list = await screen.findByRole('list', { name: 'Library' });
    for (const card of within(list).getAllByRole('listitem')) {
      const add = within(card).getByRole('button', { name: /Add .* to/i });
      const row = add.parentElement!;
      const desc = card.querySelector('p');
      const meta = within(card).getByText(/ min$/).parentElement!.parentElement!;
      if (desc) {
        expect(row.contains(desc)).toBe(true);
        expect(meta.contains(add)).toBe(false);
      } else {
        expect(row).toBe(meta);
      }
    }
  });
});
