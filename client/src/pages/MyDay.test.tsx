import type { TeamDayTask } from '@app/shared';
import { dayProgress } from '@app/shared';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mockApp, stockFixture, today } from '@/test/fixtures';

const ANNA = { id: 'm1', name: 'Anna' };

const task = (id: string, title: string, minutes: number, extra: Partial<TeamDayTask> = {}) =>
  ({
    id,
    title,
    description: '',
    minutes,
    points: minutes,
    memberId: 'm1',
    ...extra,
  }) as TeamDayTask;

/** The `/me/day` answer for these tasks. */
const day = (tasks: TeamDayTask[]) => ({
  member: ANNA,
  date: today,
  tasks,
  progress: dayProgress(tasks),
  month: { points: 120, stars: 2, possible: 300, ratio: 0.4, level: 'bronze' },
  levels: { silver: 60, gold: 85 },
});

/** Opens /my-day as Anna; the server keeps `tasks` and answers done/undo like the real one. */
async function open(initial: TeamDayTask[]) {
  let tasks = initial;
  window.history.replaceState(null, '', '/my-day');
  const fetch = mockApp(
    'housekeeper',
    stockFixture(),
    (method, path, body) => {
      if (method === 'GET' && path === '/me/day') return { status: 200, body: day(tasks) };
      const m = /^\/me\/tasks\/(.+)\/done$/.exec(path);
      if (method === 'PUT' && m) {
        const { done } = body as { done: boolean };
        tasks = tasks.map((t) => {
          if (t.id !== m[1]) return t;
          const { doneAt: _, ...rest } = t;
          return done ? { ...rest, doneAt: new Date().toISOString() } : rest;
        });
        return { status: 200, body: day(tasks) };
      }
      return undefined;
    },
    ANNA,
  );
  const { default: App } = await import('../App');
  render(<App />);
  return fetch;
}

const scale = () => screen.findByRole('progressbar', { name: "Today's progress" });

beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({
    matches: false,
    addEventListener() {},
    removeEventListener() {},
  }));
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  vi.resetModules();
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('My day', () => {
  it('greets the member by name', async () => {
    await open([task('t1', 'Beds', 30)]);
    expect(
      await screen.findByRole('heading', { name: /^Good (morning|afternoon|evening), Anna$/ }),
    ).toBeInTheDocument();
    expect(await screen.findByText('120 points')).toBeInTheDocument();
    expect(screen.getByText('Bronze brush')).toBeInTheDocument();
    expect(screen.getByText('Beds')).toBeInTheDocument();
  });

  it('Done sends PUT and moves the percent', async () => {
    const fetch = await open([task('t1', 'Beds', 30), task('t2', 'Bins', 30)]);
    expect(await scale()).toHaveAttribute('aria-valuenow', '0');
    const beds = screen.getByRole('article', { name: 'Beds' });
    await userEvent.click(within(beds).getByRole('button', { name: 'Done' }));
    await waitFor(async () => expect(await scale()).toHaveAttribute('aria-valuenow', '50'));
    expect(screen.getByText('30 / 60 min · 50 %')).toBeInTheDocument();
    await waitFor(() =>
      expect(fetch).toHaveBeenCalledWith(
        '/api/me/tasks/t1/done',
        expect.objectContaining({ method: 'PUT', body: JSON.stringify({ done: true }) }),
      ),
    );
    expect(await within(beds).findByRole('button', { name: 'Undo' })).toBeInTheDocument();
  });

  it('Undo sends done false', async () => {
    const fetch = await open([
      task('t1', 'Beds', 30, { doneAt: '2026-01-01T08:00:00.000Z' }),
      task('t2', 'Bins', 30),
    ]);
    const beds = await screen.findByRole('article', { name: 'Beds' });
    await userEvent.click(within(beds).getByRole('button', { name: 'Undo' }));
    await waitFor(() =>
      expect(fetch).toHaveBeenCalledWith(
        '/api/me/tasks/t1/done',
        expect.objectContaining({ method: 'PUT', body: JSON.stringify({ done: false }) }),
      ),
    );
    await waitFor(async () => expect(await scale()).toHaveAttribute('aria-valuenow', '0'));
  });

  it('all done shows total time and 100 %', async () => {
    const doneAt = '2026-01-01T08:00:00.000Z';
    await open([
      task('t1', 'Beds', 300, { doneAt }),
      task('t2', 'Bins', 80, { doneAt, special: true }),
    ]);
    expect(await screen.findByText('All done · 6 h 20 min · 100 %')).toBeInTheDocument();
    expect(await scale()).toHaveAttribute('aria-valuenow', '100');
  });

  it('empty state', async () => {
    await open([]);
    expect(await screen.findByText('No tasks for you today yet')).toBeInTheDocument();
  });
});
