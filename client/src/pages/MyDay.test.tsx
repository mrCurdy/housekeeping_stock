import type { TeamDayTask } from '@app/shared';
import { dayProgress, levelFor } from '@app/shared';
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

/** The `/me/day` answer for these tasks: 120 points earlier this month of 300 possible. */
let member: { id: string; name: string; salute?: object } = ANNA;

const day = (tasks: TeamDayTask[]) => {
  const done = tasks.filter((t) => t.doneAt);
  const points = 120 + done.reduce((s, t) => s + t.points, 0);
  const ratio = Math.min(1, points / 300);
  return {
    member,
    date: today,
    tasks,
    progress: dayProgress(tasks),
    month: {
      points,
      stars: 2 + done.filter((t) => t.special).length,
      possible: 300,
      ratio,
      level: levelFor(ratio),
    },
    levels: { silver: 60, gold: 85 },
  };
};

/** matchMedia that answers `reduce` for the reduced-motion query. */
const stubMotion = (reduce: boolean) =>
  vi.stubGlobal('matchMedia', (q: string) => ({
    matches: reduce && q.includes('reduced-motion'),
    addEventListener() {},
    removeEventListener() {},
  }));

/** Opens /my-day as Anna; the server keeps `tasks` and answers done/undo like the real one. */
async function open(initial: TeamDayTask[]) {
  let tasks = initial;
  window.history.replaceState(null, '', '/my-day');
  const fetch = mockApp(
    'housekeeper',
    stockFixture(),
    (method, path, body) => {
      if (method === 'GET' && path === '/me/day') return { status: 200, body: day(tasks) };
      if (method === 'PUT' && path === '/me/look') return { status: 200, body: body as object };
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
  member = ANNA;
  // jsdom has no <dialog> methods
  HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) {
    this.open = false;
  };
  stubMotion(false);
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

  it('Done shows +points float', async () => {
    await open([task('t1', 'Beds', 35), task('t2', 'Bins', 30, { special: true, points: 45 })]);
    const beds = await screen.findByRole('article', { name: 'Beds' });
    await userEvent.click(within(beds).getByRole('button', { name: 'Done' }));
    expect(await within(beds).findByText('+35')).toBeInTheDocument();
    const bins = screen.getByRole('article', { name: 'Bins' });
    await userEvent.click(within(bins).getByRole('button', { name: 'Done' }));
    expect(await within(bins).findByText('+45 ⭐')).toBeInTheDocument();
    expect(bins.querySelector('[data-star-burst]')).not.toBeNull();
    await userEvent.click(await within(beds).findByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(within(beds).queryByText('+35')).toBeNull());
  });

  it('shows the level badge and the next level hint', async () => {
    await open([task('t1', 'Beds', 30)]);
    expect(await screen.findByText('Bronze brush')).toBeInTheDocument();
    expect(screen.getByText('next level at 60 %')).toBeInTheDocument();
  });

  it('crossing 60 % shows level up', async () => {
    await open([task('t1', 'Beds', 60), task('t2', 'Bins', 30)]);
    const beds = await screen.findByRole('article', { name: 'Beds' });
    expect(screen.queryByText('Level up: Silver brush!')).toBeNull();
    await userEvent.click(within(beds).getByRole('button', { name: 'Done' }));
    expect(await screen.findByText('Level up: Silver brush!')).toBeInTheDocument();
  });

  it('100 % renders Salute', async () => {
    const { container } = { container: document.body };
    await open([
      task('t1', 'Beds', 30, { doneAt: '2026-01-01T08:00:00.000Z' }),
      task('t2', 'Bins', 30),
    ]);
    expect(container.querySelector('.salute')).toBeNull();
    const bins = await screen.findByRole('article', { name: 'Bins' });
    await userEvent.click(within(bins).getByRole('button', { name: 'Done' }));
    await waitFor(() => expect(container.querySelector('.salute')).not.toBeNull());
    expect(await screen.findByText('All done · 1 h · 100 %')).toBeInTheDocument();
  });

  it('reduced motion: no Salute, no float', async () => {
    stubMotion(true);
    await open([
      task('t1', 'Beds', 30, { doneAt: '2026-01-01T08:00:00.000Z' }),
      task('t2', 'Bins', 30),
    ]);
    const bins = await screen.findByRole('article', { name: 'Bins' });
    await userEvent.click(within(bins).getByRole('button', { name: 'Done' }));
    expect(await screen.findByText('All done · 1 h · 100 %')).toBeInTheDocument();
    expect(document.body.querySelector('.salute')).toBeNull();
    expect(within(bins).queryByText('+30')).toBeNull();
  });

  it('off → no Salute at 100 %', async () => {
    member = { ...ANNA, salute: { off: true } };
    await open([
      task('t1', 'Beds', 30, { doneAt: '2026-01-01T08:00:00.000Z' }),
      task('t2', 'Bins', 30),
    ]);
    const bins = await screen.findByRole('article', { name: 'Bins' });
    await userEvent.click(within(bins).getByRole('button', { name: 'Done' }));
    expect(await screen.findByText('All done · 1 h · 100 %')).toBeInTheDocument();
    expect(document.body.querySelector('.salute')).toBeNull();
  });

  it('member text passed to Salute', async () => {
    member = { ...ANNA, salute: { text: 'Super, Anna!', colors: 'gold' } };
    const { SALUTE_PALETTES } = await import('@app/shared');
    const seen: { text: string; colors?: readonly string[] }[] = [];
    vi.doMock('@/components/Salute', () => ({
      Salute: (props: { text: string; colors?: readonly string[] }) => {
        seen.push(props);
        return <canvas className="salute" />;
      },
    }));
    try {
      await open([
        task('t1', 'Beds', 30, { doneAt: '2026-01-01T08:00:00.000Z' }),
        task('t2', 'Bins', 30),
      ]);
      const bins = await screen.findByRole('article', { name: 'Bins' });
      await userEvent.click(within(bins).getByRole('button', { name: 'Done' }));
      await waitFor(() => expect(seen.length).toBeGreaterThan(0));
      expect(seen.at(-1)).toMatchObject({ text: 'Super, Anna!', colors: SALUTE_PALETTES.gold });
    } finally {
      vi.doUnmock('@/components/Salute');
    }
  });

  it('empty state', async () => {
    await open([]);
    expect(await screen.findByText('No tasks for you today yet')).toBeInTheDocument();
  });

  it('My colours sheet picks forest', async () => {
    const fetch = await open([task('t1', 'Beds', 30)]);
    await userEvent.click(await screen.findByRole('button', { name: 'My colours' }));
    const sheet = await screen.findByRole('dialog');
    await userEvent.click(within(sheet).getByRole('radio', { name: 'Forest' }));
    await waitFor(() => expect(document.documentElement.dataset.palette).toBe('forest'));
    expect(within(sheet).getByRole('radio', { name: 'Forest' })).toBeChecked();
    await userEvent.click(within(sheet).getByRole('radio', { name: 'Dark' }));
    const sent = fetch.mock.calls
      .filter(([url, init]) => String(url).endsWith('/me/look') && init?.method === 'PUT')
      .map(([, init]) => JSON.parse(String(init!.body)));
    expect(sent).toEqual([{ palette: 'forest' }, { theme: 'dark' }]);
    expect(localStorage.getItem('palette')).toBeNull();
    delete document.documentElement.dataset.palette;
  });
});
