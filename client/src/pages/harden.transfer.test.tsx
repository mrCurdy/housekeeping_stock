/** H10: client data transfer (another device, the poll, failures) */
import { formatDate, type StockData, type TaskTemplate } from '@app/shared';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mockApi } from '@/test/fetch';
import { stockFixture } from '@/test/fixtures';
import { installShims } from '@/test/render';

beforeEach(() => {
  installShims();
  HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) {
    this.open = false;
  };
  vi.resetModules();
});
afterEach(() => vi.unstubAllGlobals());

const template: TaskTemplate = {
  id: 'tpl',
  title: 'Windows',
  description: 'Old text',
  minutes: 30,
  points: 30,
};

const fixture = () =>
  stockFixture({
    tasks: [{ id: 't', name: 'Beds', description: 'Old way' }],
    taskGroups: [{ id: 'default', name: 'Morning' }],
    rooms: [{ id: 'r', number: '12' }],
    team: { members: [], templates: [template], days: {}, schedule: {} },
  });

/** The app at `path` as admin; `server.data` is what the next `GET /data` answers. */
async function open(path: string, seed?: (d: StockData) => void) {
  const server = { data: fixture(), gets: 0 };
  seed?.(server.data);
  const fetch = mockApi((method, url) => {
    if (url === '/auth/me') return { status: 200, body: { role: 'admin' } };
    if (url === '/data') {
      server.gets++;
      return { status: 200, body: structuredClone(server.data) };
    }
    return { status: 200, body: method === 'GET' ? {} : [] };
  });
  window.history.replaceState(null, '', path);
  const { default: App } = await import('../App');
  render(<App />);
  return { server, fetch, user: userEvent.setup() };
}

type Server = { data: StockData; gets: number };

/** Another device changes the data and this one refreshes (what the 15 s poll does). */
async function elsewhere(server: Server, change: (d: StockData) => void) {
  change(server.data);
  (document.activeElement as HTMLElement | null)?.blur();
  const before = server.gets;
  act(() => void window.dispatchEvent(new Event('focus')));
  await waitFor(() => expect(server.gets).toBeGreaterThan(before));
  await act(() => new Promise((r) => setTimeout(r, 0)));
}

const patches = (fetch: ReturnType<typeof mockApi>) =>
  fetch.mock.calls
    .filter(([, init]) => init?.method === 'PATCH')
    .map(([url, init]) => ({ url, body: JSON.parse(init!.body as string) as object }));

describe('H10 an edit form left open while another device saves', () => {
  it('#199: the task editor does not write the old wording back', async () => {
    const { server, fetch, user } = await open('/checklist');
    await user.click(await screen.findByRole('button', { name: 'Edit Beds' }));
    await elsewhere(server, (d) => (d.tasks[0]!.description = 'New way'));
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(patches(fetch)).toEqual([]);
  });

  it('#199: a task group rename does not write the old name back', async () => {
    const { server, fetch, user } = await open('/checklist');
    await user.click(await screen.findByRole('button', { name: 'Edit group Morning' }));
    await elsewhere(server, (d) => (d.taskGroups![0]!.name = 'Evening'));
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(patches(fetch)).toEqual([]);
  });

  it('#199: the room card editor does not write the old number back', async () => {
    const { server, fetch, user } = await open('/rooms/inspection');
    await user.click(await screen.findByRole('button', { name: 'Edit room 12' }));
    await elsewhere(server, (d) => (d.rooms[0]!.number = '14'));
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(patches(fetch)).toEqual([]);
  });

  it('#199: the library task dialog sends only what the user changed', async () => {
    const { server, fetch, user } = await open('/team');
    await user.click(await screen.findByRole('button', { name: 'Edit Windows' }));
    await elsewhere(server, (d) => (d.team!.templates[0]!.description = 'New text'));
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(patches(fetch).filter((p) => 'description' in p.body)).toEqual([]);
  });
});

describe('#199 the other edit forms', () => {
  const withDayTemplate = (d: StockData) => {
    d.team!.dayTemplates = [{ id: 'dt', name: 'Weekday', tasks: [] }];
    d.team!.dayTemplateOf = { [formatDate(new Date())]: 'dt' };
  };
  const withMember = (d: StockData) => {
    d.team!.members = [{ id: 'm', name: 'Anna', salute: { text: 'Old cheer' } }];
  };

  it('#199: a day template rename does not write the old name back', async () => {
    const { server, fetch, user } = await open('/team', withDayTemplate);
    await user.click(await screen.findByRole('button', { name: 'Edit template' }));
    await elsewhere(server, (d) => (d.team!.dayTemplates![0]!.name = 'Weekend'));
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(patches(fetch)).toEqual([]);
  });

  it('#199: the fireworks dialog does not write the old salute back', async () => {
    const { server, fetch, user } = await open('/team/profiles', withMember);
    await user.click(await screen.findByRole('button', { name: 'Fireworks of Anna' }));
    await elsewhere(server, (d) => (d.team!.members[0]!.salute = { text: 'New cheer' }));
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(patches(fetch)).toEqual([]);
  });

  it('#199: a changed salute colour keeps the text another device saved', async () => {
    const { server, fetch, user } = await open('/team/profiles', withMember);
    await user.click(await screen.findByRole('button', { name: 'Fireworks of Anna' }));
    await elsewhere(server, (d) => (d.team!.members[0]!.salute = { text: 'New cheer' }));
    await user.click(screen.getByRole('button', { name: /gold/i }));
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(patches(fetch).map((p) => p.body)).toEqual([
      { salute: { text: 'New cheer', colors: 'gold' } },
    ]);
  });
});

describe('#199 what the user typed is still sent', () => {
  it('#199: the task editor keeps the typed name and sends only it', async () => {
    const { server, fetch, user } = await open('/checklist');
    await user.click(await screen.findByRole('button', { name: 'Edit Beds' }));
    const name = screen.getByRole('textbox', { name: 'Task' });
    await user.clear(name);
    await user.type(name, 'Bunks');
    await elsewhere(server, (d) => (d.tasks[0]!.description = 'New way'));
    expect(name).toHaveValue('Bunks');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(patches(fetch).map((p) => p.body)).toEqual([
      { name: 'Bunks', from: formatDate(new Date()) },
    ]);
  });

  it('#199: the library task dialog sends the changed minutes and points only', async () => {
    const { server, fetch, user } = await open('/team');
    await user.click(await screen.findByRole('button', { name: 'Edit Windows' }));
    const minutes = screen.getByRole('spinbutton', { name: /min/i });
    await user.clear(minutes);
    await user.type(minutes, '45');
    await elsewhere(server, (d) => (d.team!.templates[0]!.description = 'New text'));
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(patches(fetch).map((p) => p.body)).toEqual([
      { minutes: 45, points: expect.any(Number), lang: 'en' },
    ]);
  });
});

describe('H10 the refresh after a tick', () => {
  it('#200: a ticked checkbox keeping the focus does not stop the refresh', async () => {
    const { server, user } = await open('/checklist');
    const box = await screen.findByRole('checkbox', { name: 'Beds' });
    await user.click(box);
    expect(box).toHaveFocus();
    server.data.tasks[0]!.name = 'Beds and towels';
    const before = server.gets;
    act(() => void window.dispatchEvent(new Event('focus')));
    await waitFor(() => expect(server.gets).toBeGreaterThan(before), { timeout: 200 });
  });

  it('#200: a focused text field still holds the refresh off', async () => {
    const { server, user } = await open('/checklist');
    await user.click(await screen.findByRole('button', { name: 'Edit Beds' }));
    expect(screen.getByRole('textbox', { name: 'Task' })).toHaveFocus();
    const before = server.gets;
    act(() => void window.dispatchEvent(new Event('focus')));
    await act(() => new Promise((r) => setTimeout(r, 50)));
    expect(server.gets).toBe(before);
  });
});
