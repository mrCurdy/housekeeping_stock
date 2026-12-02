import type { TaskTemplate } from '@app/shared';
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
    });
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
    expect(bodyOf(sent(fetch, 'PATCH', '/team/templates/t1'))).toMatchObject({
      title: 'Lobby cleaning',
      minutes: 15,
      points: 15,
    });

    await user.click(screen.getByRole('button', { name: 'Delete Lobby cleaning' }));
    const confirm = await screen.findByRole('dialog');
    await user.click(within(confirm).getByRole('button', { name: 'Delete' }));
    expect(await screen.findByText('No tasks in the library yet.')).toBeInTheDocument();
    expect(sent(fetch, 'DELETE', '/team/templates/t1')).toBeDefined();
  });

  /** The server's reply to POST with `count`: that many copies. */
  const copies: Route = (method, path, body) => {
    if (method === 'POST' && path === `/team/days/${today}/tasks`) {
      const { count } = body as { count: number };
      return {
        status: 201,
        body: Array.from({ length: count }, (_, n) => ({
          ...RECEPTION,
          id: `n${n}`,
          templateId: 't1',
        })),
      };
    }
  };

  it('the "+ Day" button opens the quantity popover', async () => {
    await open([RECEPTION], copies);
    const button = screen.getByRole('button', { name: 'Add Reception cleaning to day' });
    expect(button).toHaveTextContent('+ Day');
    await userEvent.setup().click(button);
    expect(screen.getByRole('spinbutton', { name: 'How many?' })).toHaveValue(1);
  });

  it('Add to day ×3 sends count 3 and shows three copies', async () => {
    const fetch = await open([RECEPTION], copies);
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Add Reception cleaning to day' }));
    const howMany = screen.getByRole('spinbutton', { name: 'How many?' });
    expect(howMany).toHaveValue(1);
    await user.click(screen.getByRole('button', { name: 'More' }));
    await user.click(screen.getByRole('button', { name: 'More' }));
    await user.click(screen.getByRole('button', { name: 'Add ×3' }));
    const day = screen.getByRole('region', { name: 'Day' });
    await waitFor(() => expect(within(day).getByText('×3')).toBeInTheDocument());
    expect(bodyOf(sent(fetch, 'POST', `/team/days/${today}/tasks`))).toEqual({
      templateId: 't1',
      count: 3,
    });
    expect(screen.queryByRole('spinbutton', { name: 'How many?' })).not.toBeInTheDocument();
  });

  it('the count can be typed, Enter adds, Escape closes', async () => {
    const fetch = await open([RECEPTION], copies);
    const user = userEvent.setup();
    const add = screen.getByRole('button', { name: 'Add Reception cleaning to day' });
    await user.click(add);
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('spinbutton', { name: 'How many?' })).not.toBeInTheDocument();
    await user.click(add);
    const howMany = screen.getByRole('spinbutton', { name: 'How many?' });
    await user.clear(howMany);
    await user.type(howMany, '6{Enter}');
    await waitFor(() =>
      expect(bodyOf(sent(fetch, 'POST', `/team/days/${today}/tasks`))).toEqual({
        templateId: 't1',
        count: 6,
      }),
    );
  });
});
