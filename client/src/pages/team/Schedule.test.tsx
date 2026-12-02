import type { TeamData } from '@app/shared';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mockApp, stockFixture, today } from '@/test/fixtures';

const month = today.slice(0, 7);
const day = (n: number) => `${month}-${String(n).padStart(2, '0')}`;

const TEAM: TeamData = {
  members: [
    { id: 'm1', name: 'Anna' },
    { id: 'm2', name: 'Maria' },
    { id: 'm3', name: 'Olga', archived: true },
  ],
  templates: [],
  days: {},
  schedule: { m2: { [day(2)]: 8, [day(3)]: 6.5 }, m3: { [day(1)]: 8 } },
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

/** Opens the Schedule tab as the admin. */
async function open(team: TeamData = TEAM) {
  window.history.replaceState(null, '', '/team/schedule');
  const fetch = mockApp('admin', stockFixture({ team }));
  const { default: App } = await import('../../App');
  render(<App />);
  await screen.findByRole('table', { name: 'Schedule' });
  return fetch;
}

const puts = (fetch: ReturnType<typeof mockApp>, path: string) =>
  fetch.mock.calls
    .filter(([url, init]) => url === `/api${path}` && init?.method === 'PUT')
    .map(([, init]) => JSON.parse(init!.body as string) as unknown);

describe('Schedule tab', () => {
  it('click empty cell sets 8 and sends PUT', async () => {
    const fetch = await open();
    const cell = screen.getByRole('button', { name: 'Anna, 1' });
    expect(cell).toHaveTextContent('');
    await userEvent.setup().click(cell);
    expect(await screen.findByRole('button', { name: 'Anna, 1' })).toHaveTextContent('8');
    expect(puts(fetch, `/team/schedule/m1/${day(1)}`)).toEqual([{ hours: 8 }]);
  });

  it('editing to 6 sends 6, clearing sends 0', async () => {
    const fetch = await open();
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Maria, 2' }));
    const input = await screen.findByRole('spinbutton', { name: 'Hours: Maria, 2' });
    await user.clear(input);
    await user.type(input, '6{Enter}');
    expect(await screen.findByRole('button', { name: 'Maria, 2' })).toHaveTextContent('6');
    expect(puts(fetch, `/team/schedule/m2/${day(2)}`)).toEqual([{ hours: 6 }]);

    await user.click(screen.getByRole('button', { name: 'Maria, 2' }));
    await user.clear(await screen.findByRole('spinbutton', { name: 'Hours: Maria, 2' }));
    await user.keyboard('{Enter}');
    expect(await screen.findByRole('button', { name: 'Maria, 2' })).toHaveTextContent('');
    expect(puts(fetch, `/team/schedule/m2/${day(2)}`)).toEqual([{ hours: 6 }, { hours: 0 }]);
  });

  it('row total sums the month and the footer counts people per day', async () => {
    await open();
    const row = screen.getByRole('row', { name: /Maria/ });
    expect(within(row).getByLabelText('Total hours')).toHaveTextContent('14.5');
    const footer = screen.getByRole('row', { name: /Working/ });
    expect(within(footer).getByLabelText('Working on 2')).toHaveTextContent('1');
    expect(within(footer).getByLabelText('Working on 1')).toHaveTextContent('');
  });

  it('archived members are not listed', async () => {
    await open();
    expect(screen.getByRole('rowheader', { name: 'Anna' })).toBeInTheDocument();
    expect(screen.queryByRole('rowheader', { name: 'Olga' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Olga, 1' })).not.toBeInTheDocument();
  });

  it('month switch shows the other month', async () => {
    await open();
    const user = userEvent.setup();
    const label = (d: Date) => d.toLocaleDateString('en', { month: 'long', year: 'numeric' });
    const [y, m] = month.split('-').map(Number);
    expect(screen.getByText(label(new Date(y!, m! - 1, 1)))).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Next month' }));
    expect(await screen.findByText(label(new Date(y!, m!, 1)))).toBeInTheDocument();
    const row = screen.getByRole('row', { name: /Maria/ });
    expect(within(row).getByLabelText('Total hours')).toHaveTextContent('0');
    const days = new Date(y!, m! + 1, 0).getDate();
    expect(screen.getByRole('button', { name: `Anna, ${days}` })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: `Anna, ${days + 1}` })).not.toBeInTheDocument();
  });
});
