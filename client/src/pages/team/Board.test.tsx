import type { TeamData, TeamDayTask } from '@app/shared';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mockApp, stockFixture, today } from '@/test/fixtures';
import { TEMPLATE_DRAG } from './Library';

type Route = NonNullable<Parameters<typeof mockApp>[2]>;

const task = (id: string, title: string, minutes: number, memberId?: string): TeamDayTask => ({
  id,
  title,
  description: '',
  minutes,
  points: minutes,
  ...(memberId && { memberId }),
});

/** Anna 8 h, Maria 0.5 h (overloaded), Olga no hours but a task, Petra archived, Ivan off. */
const TEAM: TeamData = {
  members: [
    { id: 'm1', name: 'Anna' },
    { id: 'm2', name: 'Maria' },
    { id: 'm3', name: 'Olga' },
    { id: 'm4', name: 'Petra', archived: true },
    { id: 'm5', name: 'Ivan' },
  ],
  templates: [{ id: 't1', title: 'Reception cleaning', description: '', minutes: 15, points: 15 }],
  days: {
    [today]: [
      task('d1', 'Windows', 30),
      task('d2', 'Lobby', 20, 'm3'),
      task('d3', 'Bathrooms', 60, 'm2'),
    ],
  },
  schedule: { m1: { [today]: 8 }, m2: { [today]: 0.5 }, m4: { [today]: 8 } },
};

/** What the server answers for a POST: the template's copy. */
const copyRoute: Route = (method, path, body) => {
  if (method === 'POST' && path === `/team/days/${today}/tasks`) {
    const { memberId } = body as { memberId?: string };
    return {
      status: 201,
      body: { ...task('n1', 'Reception cleaning', 15, memberId), templateId: 't1' },
    };
  }
};

beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({
    matches: false,
    addEventListener() {},
    removeEventListener() {},
  }));
  vi.resetModules();
});
afterEach(() => vi.unstubAllGlobals());

async function open(team: TeamData = TEAM, route: Route = copyRoute) {
  window.history.replaceState(null, '', '/team');
  const fetch = mockApp('admin', stockFixture({ team }), route);
  const { default: App } = await import('../../App');
  render(<App />);
  await screen.findByRole('region', { name: 'Day' });
  return fetch;
}

const sent = (fetch: ReturnType<typeof mockApp>, method: string, path: string) =>
  fetch.mock.calls.find(([url, init]) => url === `/api${path}` && init?.method === method);
const bodyOf = (call: ReturnType<typeof sent>) => JSON.parse(call![1]!.body as string) as unknown;
const column = (name: string) => screen.getByRole('region', { name });

async function menu(title: string, item: string) {
  const user = userEvent.setup();
  await user.click(screen.getByRole('button', { name: `Actions for ${title}` }));
  await user.click(screen.getByRole('menuitem', { name: item }));
}

describe('Planning board', () => {
  it('only scheduled members get columns, plus unscheduled with tasks', async () => {
    await open();
    expect(column('Anna')).toBeInTheDocument();
    expect(column('Maria')).toBeInTheDocument();
    expect(within(column('Olga')).getByText('Not scheduled')).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Petra' })).not.toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Ivan' })).not.toBeInTheDocument();
    expect(within(column('Day')).getByText('Windows')).toBeInTheDocument();
    expect(within(column('Day')).getByText('Total: 30 min')).toBeInTheDocument();
  });

  it("member headers show each member's month level badge", async () => {
    const days = {
      [today]: TEAM.days[today]!.map((t) =>
        t.id === 'd3' ? { ...t, doneAt: '2026-01-01T08:00:00.000Z' } : t,
      ),
    };
    await open({ ...TEAM, days });
    expect(within(column('Anna')).getByText('Bronze brush')).toBeInTheDocument();
    expect(within(column('Maria')).getByText('Golden brush')).toBeInTheDocument();
  });

  it('Add to day (menu) sends POST and shows the copy', async () => {
    const fetch = await open();
    await userEvent
      .setup()
      .click(screen.getByRole('button', { name: 'Add Reception cleaning to day' }));
    expect(await within(column('Day')).findByText('Reception cleaning')).toBeInTheDocument();
    expect(bodyOf(sent(fetch, 'POST', `/team/days/${today}/tasks`))).toEqual({ templateId: 't1' });
  });

  it('Assign to (menu) moves it and the header load updates', async () => {
    const fetch = await open();
    expect(within(column('Anna')).getByText('0 min / 8 h')).toBeInTheDocument();
    await menu('Windows', 'Assign to Anna');
    expect(within(column('Anna')).getByText('Windows')).toBeInTheDocument();
    expect(within(column('Day')).queryByText('Windows')).not.toBeInTheDocument();
    expect(within(column('Anna')).getByText('30 min / 8 h')).toBeInTheDocument();
    await waitFor(() =>
      expect(bodyOf(sent(fetch, 'PATCH', `/team/days/${today}/tasks/d1`))).toEqual({
        memberId: 'm1',
      }),
    );
  });

  it('over hours shows the red state', async () => {
    await open();
    const maria = column('Maria');
    expect(within(maria).getByText('1 h / 30 min')).toBeInTheDocument();
    expect(within(maria).getByText('Overloaded')).toBeInTheDocument();
    expect(within(maria).getByRole('progressbar')).toHaveAttribute('data-over', 'true');
    expect(within(column('Anna')).queryByText('Overloaded')).not.toBeInTheDocument();
  });

  it('drop event with a template id copies and assigns', async () => {
    const fetch = await open();
    const dataTransfer = { types: [TEMPLATE_DRAG], getData: () => 't1', dropEffect: 'copy' };
    fireEvent.dragOver(column('Anna'), { dataTransfer });
    fireEvent.drop(column('Anna'), { dataTransfer });
    expect(await within(column('Anna')).findByText('Reception cleaning')).toBeInTheDocument();
    expect(bodyOf(sent(fetch, 'POST', `/team/days/${today}/tasks`))).toEqual({
      templateId: 't1',
      memberId: 'm1',
    });
  });

  it('unassign returns it to Day', async () => {
    const fetch = await open();
    await menu('Lobby', 'Unassign');
    expect(within(column('Day')).getByText('Lobby')).toBeInTheDocument();
    await waitFor(() =>
      expect(bodyOf(sent(fetch, 'PATCH', `/team/days/${today}/tasks/d2`))).toEqual({
        memberId: null,
      }),
    );
  });

  it('ticks a task done and removes one from the day', async () => {
    const fetch = await open();
    await userEvent.setup().click(screen.getByRole('checkbox', { name: 'Done: Bathrooms' }));
    expect(within(column('Maria')).getByText('Done 100 %')).toBeInTheDocument();
    expect(bodyOf(sent(fetch, 'PUT', `/team/days/${today}/tasks/d3/done`))).toEqual({
      done: true,
    });
    await menu('Windows', 'Remove from day');
    expect(screen.queryByText('Windows')).not.toBeInTheDocument();
    await waitFor(() => expect(sent(fetch, 'DELETE', `/team/days/${today}/tasks/d1`)).toBeTruthy());
  });

  it('nobody scheduled shows a hint with a link to Schedule', async () => {
    await open({ ...TEAM, days: {}, schedule: {} });
    const hint = screen.getByText(/^Nobody scheduled — set hours in/);
    expect(hint).toHaveTextContent('Nobody scheduled — set hours in Schedule');
    expect(within(hint).getByRole('link', { name: 'Schedule' })).toHaveAttribute(
      'href',
      '/team/schedule',
    );
  });
});
