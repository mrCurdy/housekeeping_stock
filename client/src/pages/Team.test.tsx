import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mockApp, stockFixture } from '@/test/fixtures';

type Route = NonNullable<Parameters<typeof mockApp>[2]>;

const team = () => ({
  members: [{ id: 'm1', name: 'Anna' }],
  templates: [],
  days: {},
  schedule: {},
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
  vi.resetModules();
});
afterEach(() => vi.unstubAllGlobals());

/** Opens `path` as the admin with one member (Anna). */
async function open(path: string, route?: Route) {
  window.history.replaceState(null, '', path);
  const fetch = mockApp('admin', stockFixture({ team: team() }), route);
  const { default: App } = await import('../App');
  render(<App />);
  await screen.findByRole('tablist');
  return fetch;
}

const sent = (fetch: ReturnType<typeof mockApp>, method: string, path: string) =>
  fetch.mock.calls.find(([url, init]) => url === `/api${path}` && init?.method === method);

/** Fills the add form and sends it. */
async function addMember(name: string, pin: string) {
  const user = userEvent.setup();
  const form = screen.getByRole('form', { name: 'Add member' });
  await user.type(within(form).getByLabelText('Name'), name);
  await user.type(within(form).getByLabelText('PIN'), pin);
  await user.click(within(form).getByRole('button', { name: 'Add member' }));
}

describe('Team page', () => {
  it('the page is called Dispatcher', async () => {
    await open('/team');
    expect(screen.getByRole('heading', { level: 1, name: 'Dispatcher' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Dispatcher' })).toBeInTheDocument();
  });

  it('admin sees tabs and switches by URL', async () => {
    await open('/team');
    expect(screen.getByRole('tab', { name: 'Plan' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('heading', { name: 'Library' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Day' })).toBeInTheDocument();
    expect(screen.getByText(/^Nobody scheduled/)).toBeInTheDocument();

    await userEvent.setup().click(screen.getByRole('tab', { name: 'Profiles' }));
    await waitFor(() => expect(window.location.pathname).toBe('/team/profiles'));
    expect(screen.getByRole('tab', { name: 'Profiles' })).toHaveAttribute('aria-selected', 'true');
    expect(await screen.findByRole('textbox', { name: 'Name of Anna' })).toBeInTheDocument();

    await userEvent.setup().click(screen.getByRole('tab', { name: 'Schedule' }));
    await waitFor(() => expect(window.location.pathname).toBe('/team/schedule'));
  });

  it('Plan: the date switcher shares the row with the tabs; Schedule has none', async () => {
    await open('/team');
    const tablist = screen.getByRole('tablist');
    const row = tablist.parentElement!;
    expect(within(row).getByRole('button', { name: 'Today' })).toBeInTheDocument();
    expect(row.contains(screen.getByRole('tabpanel'))).toBe(false);
    expect(
      within(screen.getByRole('tabpanel')).queryByRole('button', { name: 'Today' }),
    ).toBeNull();
    await userEvent.setup().click(screen.getByRole('tab', { name: 'Schedule' }));
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Today' })).toBeNull());
  });

  it('opens the tab the URL names', async () => {
    await open('/team/schedule');
    expect(screen.getByRole('tab', { name: 'Schedule' })).toHaveAttribute('aria-selected', 'true');
  });

  it('Profiles: add member sends POST and shows it', async () => {
    const fetch = await open('/team/profiles', (method, path) =>
      method === 'POST' && path === '/team/members'
        ? { status: 201, body: { id: 'm2', name: 'Maria' } }
        : undefined,
    );
    await addMember('Maria', '2002');
    expect(await screen.findByRole('textbox', { name: 'Name of Maria' })).toBeInTheDocument();
    const call = sent(fetch, 'POST', '/team/members');
    expect(JSON.parse(call![1]!.body as string)).toEqual({ name: 'Maria', pin: '2002' });
  });

  it('PIN taken shows who has it', async () => {
    const fetch = await open('/team/profiles', (method, path) =>
      method === 'POST' && path === '/team/members'
        ? {
            status: 400,
            body: {
              error: { code: 'BAD_REQUEST', message: 'x', details: { pinTakenBy: 'housekeeper' } },
            },
          }
        : undefined,
    );
    await addMember('Maria', '1111');
    expect(await screen.findByText('The housekeeper already uses this PIN')).toBeInTheDocument();
    expect(sent(fetch, 'POST', '/team/members')).toBeDefined();
    expect(screen.queryByRole('textbox', { name: 'Name of Maria' })).not.toBeInTheDocument();
  });

  it('delete 409 shows archive hint', async () => {
    const fetch = await open('/team/profiles', (method, path) =>
      method === 'DELETE' && path === '/team/members/m1'
        ? { status: 409, body: { error: { code: 'CONFLICT', message: 'x' } } }
        : undefined,
    );
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Delete Anna' }));
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));
    expect(
      await screen.findByText('Anna has task history. Archive the profile instead.'),
    ).toBeInTheDocument();
    expect(sent(fetch, 'DELETE', '/team/members/m1')).toBeDefined();
    expect(screen.getByRole('textbox', { name: 'Name of Anna' })).toBeInTheDocument();
  });

  it('archives a member after a confirm and marks it', async () => {
    const fetch = await open('/team/profiles', (method, path) =>
      method === 'PATCH' && path === '/team/members/m1'
        ? { status: 200, body: { id: 'm1', name: 'Anna', archived: true } }
        : undefined,
    );
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Archive Anna' }));
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Archive' }));
    expect(await screen.findByText('Archived')).toBeInTheDocument();
    const call = sent(fetch, 'PATCH', '/team/members/m1');
    expect(JSON.parse(call![1]!.body as string)).toEqual({ archived: true });
  });
});
