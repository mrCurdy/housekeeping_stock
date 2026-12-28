import type { TeamData, TeamDayTask } from '@app/shared';
import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mockApp, stockFixture, today } from '@/test/fixtures';
import { installShims } from '@/test/render';

/** H16: the planning board. */
const task = (id: string, title: string, memberId?: string): TeamDayTask => ({
  id,
  templateId: title,
  title,
  description: '',
  minutes: 10,
  points: 10,
  ...(memberId && { memberId }),
});

const team = (tasks: TeamDayTask[]): TeamData => ({
  members: [
    { id: 'm1', name: 'Anna' },
    { id: 'm2', name: 'Petra', archived: true },
  ],
  templates: ['Alpha', 'Beta', 'Gamma'].map((x) => ({
    id: x,
    title: x,
    description: '',
    minutes: 10,
    points: 10,
  })),
  days: { [today]: tasks },
  schedule: { m1: { [today]: 8 } },
});

beforeEach(() => {
  installShims();
  vi.resetModules();
});
afterEach(() => vi.unstubAllGlobals());

async function open(tasks: TeamDayTask[]) {
  window.history.replaceState(null, '', '/team');
  const fetch = mockApp('admin', stockFixture({ team: team(tasks) }), (method) =>
    method === 'GET' ? undefined : { status: 200, body: {} },
  );
  const { default: App } = await import('../App');
  render(<App />);
  await screen.findByRole('region', { name: 'Day' });
  return fetch;
}

const day = () => screen.getByRole('region', { name: 'Day' });

describe('harden: planning board', () => {
  it('#196: a group card dragged down lands where it is dropped', async () => {
    await open([task('a1', 'Alpha'), task('a2', 'Alpha'), task('b', 'Beta'), task('c', 'Gamma')]);
    const card = (name: string) => within(day()).getByRole('heading', { name }).closest('li')!;
    const dataTransfer = {
      types: ['application/x-team-task'],
      getData: () => 'a1,a2',
      dropEffect: 'move',
    };
    fireEvent.dragOver(card('Gamma'), { dataTransfer });
    fireEvent.drop(card('Gamma'), { dataTransfer });
    const titles = within(day())
      .getAllByRole('heading', { name: /^(Alpha|Beta|Gamma)$/ })
      .map((x) => x.textContent);
    expect(titles).toEqual(['Beta', 'Alpha', 'Gamma']);
  });

  it('#197: an archived member is not offered as an assign target', async () => {
    await open([task('b', 'Beta'), task('c', 'Gamma', 'm2')]);
    await userEvent.setup().click(screen.getByRole('tab', { name: /^Petra / }));
    expect(
      within(day()).queryByRole('button', { name: 'Assign to Petra' }),
    ).not.toBeInTheDocument();
  });

  it('#197: nothing adds or drops a task onto an archived member', async () => {
    const fetch = await open([task('b', 'Beta'), task('c', 'Gamma', 'm2')]);
    await userEvent.setup().click(screen.getByRole('tab', { name: /^Petra / }));
    const panel = screen.getByRole('region', { name: 'Petra' });
    expect(within(panel).getByRole('button', { name: /Gamma.*Petra/ })).toBeDisabled();
    const dataTransfer = { types: ['application/x-team-task'], getData: () => 'b' };
    fireEvent.drop(panel, { dataTransfer });
    fireEvent.drop(screen.getByRole('tab', { name: /^Petra / }), { dataTransfer });
    expect(fetch.mock.calls.filter(([, init]) => init?.method === 'PATCH')).toEqual([]);
  });

  it.fails('#198: leaving the quantity field of a 51-copy card removes nothing', async () => {
    const fetch = await open(Array.from({ length: 51 }, (_, i) => task(`a${i}`, 'Alpha')));
    const field = within(day()).getByRole('spinbutton');
    fireEvent.focus(field);
    fireEvent.blur(field);
    await new Promise((r) => setTimeout(r, 50));
    expect(fetch.mock.calls.filter(([, init]) => init?.method === 'DELETE')).toEqual([]);
  });
});
