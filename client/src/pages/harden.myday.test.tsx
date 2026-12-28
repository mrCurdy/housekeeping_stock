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

/** The `/me/day` answer for these tasks: 100 points possible today; 120 points earlier this month. */
let member: { id: string; name: string; salute?: object } = ANNA;
/** PUT done answers 409 and changes nothing. */
let failDone = false;

const day = (tasks: TeamDayTask[]) => {
  const done = tasks.filter((t) => t.doneAt);
  const points = done.reduce((s, t) => s + t.points, 0);
  const stars = done.filter((t) => t.special).length;
  const ratio = Math.min(1, points / 100);
  return {
    member,
    date: today,
    tasks,
    progress: dayProgress(tasks),
    today: { points, stars, possible: 100, ratio, level: levelFor(ratio) },
    month: { points: 120 + points, stars: 2 + stars },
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
      if (method === 'POST' && /^\/me\/tasks\/.+\/note$/.test(path)) {
        const { text } = body as { text: string };
        return { status: 201, body: { id: 'n9', date: today, by: 'Anna', text } };
      }
      const m = /^\/me\/tasks\/(.+)\/done$/.exec(path);
      if (method === 'PUT' && m) {
        if (failDone) return { status: 409, body: { error: 'Room not chosen yet' } };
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

beforeEach(() => {
  member = ANNA;
  failDone = false;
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
  delete (Element.prototype as Partial<Element>).animate;
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('H17: my day when a Done fails', () => {
  beforeEach(() => {
    failDone = true;
  });

  it('shows a toast and the task is open again', async () => {
    await open([task('t1', 'Mop', 10)]);
    const user = userEvent.setup();
    const card = await screen.findByRole('article');
    await user.click(within(card).getByRole('button', { name: /Done/ }));
    expect(await screen.findByText('Not saved')).toBeInTheDocument();
    await waitFor(() =>
      expect(within(card).queryByRole('button', { name: /Undo/ })).not.toBeInTheDocument(),
    );
  });

  it.fails(
    '#210: the notes window does not stay at "Room 305 cleaned" after a refused Done',
    async () => {
      await open([
        task('g1', '', 60, {
          kind: 'cleaning',
          single: true,
          templateId: 'tpl-general-cleaning',
          roomId: 'r305',
          room: { id: 'r305', number: '305', notes: [] },
        } as Partial<TeamDayTask>),
      ]);
      const user = userEvent.setup();
      const card = await screen.findByRole('article');
      await user.click(within(card).getByRole('button', { name: /Done/ }));
      expect(await screen.findByText('Not saved')).toBeInTheDocument();
      await waitFor(() => expect(screen.queryByText('Room 305 cleaned ✓')).not.toBeInTheDocument());
    },
  );
});
