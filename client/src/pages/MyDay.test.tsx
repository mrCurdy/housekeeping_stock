import type { TeamDayTask } from '@app/shared';
import { addDays, dayProgress, formatDate, levelFor, parseDateLocal } from '@app/shared';
import { act, render, screen, waitFor, within } from '@testing-library/react';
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

/** The task cards' titles in screen order. */
const titles = () =>
  screen.getAllByRole('article').map((a) => within(a).getByRole('heading').textContent);

/** A fake Web Animations API: returns the flights (`sel`) started so far (finish() lands one). */
const stubAnimate = (sel = '[data-star-flight]') => {
  const started: { el: Element; finish: () => void }[] = [];
  // jsdom has no Element.animate
  Element.prototype.animate = vi.fn(function (this: Element) {
    const anim = {
      onfinish: null as null | (() => void),
      cancel() {},
      finish() {
        anim.onfinish?.();
      },
    };
    started.push({ el: this, finish: () => anim.finish() });
    return anim as unknown as Animation;
  });
  return () => started.filter((a) => a.el.closest(sel));
};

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
  delete (Element.prototype as Partial<Element>).animate;
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('My day', () => {
  it('greets the member by name', async () => {
    await open([task('t1', 'Beds', 30)]);
    expect(
      await screen.findByRole('heading', { name: /^Good (morning|afternoon|evening), Anna$/ }),
    ).toBeInTheDocument();
    expect(await screen.findByTestId('points-number')).toHaveTextContent('120');
    expect(screen.getByTestId('points-word')).toHaveTextContent('points');
    expect(screen.getByText('Bronze brush')).toBeInTheDocument();
    expect(screen.getByText('Beds')).toBeInTheDocument();
  });

  it('greeting and name on their own lines, each truncated (#255)', async () => {
    await open([task('t1', 'Beds', 30)]);
    const heading = await screen.findByRole('heading', { level: 1 });
    expect(heading).toHaveAccessibleName(/^Good (morning|afternoon|evening), Anna$/);
    const [greeting, name] = heading.children;
    expect(greeting).toHaveTextContent(/^Good (morning|afternoon|evening),$/);
    expect(greeting).toHaveClass('block', 'truncate');
    expect(greeting!.querySelector('.sr-only')).toHaveTextContent(',');
    expect(name).toHaveTextContent(/^Anna$/);
    expect(name).toHaveClass('block', 'truncate');
  });

  it.each([
    [0, 'Good evening'],
    [4, 'Good evening'],
    [5, 'Good morning'],
    [11, 'Good morning'],
    [12, 'Good afternoon'],
    [17, 'Good afternoon'],
    [18, 'Good evening'],
    [23, 'Good evening'],
  ])('greeting by the hour: %i h is "%s" (#255)', async (hour, greeting) => {
    vi.spyOn(Date.prototype, 'getHours').mockReturnValue(hour);
    await open([task('t1', 'Beds', 30)]);
    expect(await screen.findByRole('heading', { name: `${greeting}, Anna` })).toBeInTheDocument();
  });

  it('Done sends PUT and moves the percent', async () => {
    const fetch = await open([task('t1', 'Beds', 30), task('t2', 'Bins', 30)]);
    expect(await scale()).toHaveAttribute('aria-valuenow', '0');
    const beds = screen.getByRole('article', { name: 'Beds' });
    await userEvent.click(within(beds).getByRole('button', { name: 'Done' }));
    await waitFor(async () => expect(await scale()).toHaveAttribute('aria-valuenow', '50'));
    expect(screen.getByText('30 min / 1 h · 50 %')).toBeInTheDocument();
    await waitFor(() =>
      expect(fetch).toHaveBeenCalledWith(
        '/api/me/tasks/t1/done',
        expect.objectContaining({ method: 'PUT', body: JSON.stringify({ done: true }) }),
      ),
    );
    expect(await within(beds).findByRole('button', { name: 'Undo' })).toBeInTheDocument();
  });

  it('progress line shows hours and minutes', async () => {
    await open([
      task('t1', 'Beds', 95, { doneAt: '2026-01-01T08:00:00.000Z' }),
      task('t2', 'Bins', 385),
    ]);
    expect(await screen.findByText('1 h 35 min / 8 h · 20 %')).toBeInTheDocument();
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
    const float = await screen.findByText('+35');
    expect(float.className).toContain('text-3xl');
    expect(float.className).toContain('animate-float-up');
    const bins = screen.getByRole('article', { name: 'Bins' });
    await userEvent.click(within(bins).getByRole('button', { name: 'Done' }));
    expect(await screen.findByText('+45 ⭐')).toBeInTheDocument();
    expect(document.querySelector('[data-star-burst]')).not.toBeNull();
    await userEvent.click(await within(beds).findByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(screen.queryByText('+35')).toBeNull());
  });

  it('float and burst play in the overlay layer, not inside the sliding card', async () => {
    await open([task('t1', 'Bins', 30, { special: true, points: 45 }), task('t2', 'Beds', 30)]);
    const bins = await screen.findByRole('article', { name: 'Bins' });
    await userEvent.click(within(bins).getByRole('button', { name: 'Done' }));
    const float = await screen.findByText('+45 ⭐');
    const burst = document.querySelector('[data-star-burst]')!;
    expect(burst).not.toBeNull();
    const card = screen.getByRole('article', { name: 'Bins' });
    expect(card.contains(float)).toBe(false);
    expect(card.contains(burst)).toBe(false);
    expect(float.closest('[data-cheer-layer]')).not.toBeNull();
  });

  it('shows the level badge and the next level hint', async () => {
    await open([task('t1', 'Beds', 30)]);
    expect(await screen.findByText('Bronze brush')).toBeInTheDocument();
    expect(screen.getByText('next level at 60 %')).toBeInTheDocument();
  });

  it("badge shows today's level and Today %", async () => {
    await open([
      task('t1', 'Beds', 70, { doneAt: '2026-01-01T08:00:00.000Z' }),
      task('t2', 'Bins', 30),
    ]);
    expect(await screen.findByText('Silver brush')).toBeInTheDocument();
    expect(screen.getByText('Today: 70 %')).toBeInTheDocument();
    expect(screen.getByText('next level at 85 %')).toBeInTheDocument();
    expect(screen.getByTestId('points-number')).toHaveTextContent('190');
    expect(screen.queryByText(/This month/)).toBeNull();
  });

  it('crossing 60 % renders a flying level badge (no dialog/backdrop) and the badge shows Silver after it lands', async () => {
    const flights = stubAnimate('[data-level-flight]');
    await open([
      task('t1', 'Beds', 30, { doneAt: '2026-01-01T08:00:00.000Z' }),
      task('t2', 'Bins', 30),
    ]);
    const bins = await screen.findByRole('article', { name: 'Bins' });
    expect(document.querySelector('[data-level-flight]')).toBeNull();
    await userEvent.click(within(bins).getByRole('button', { name: 'Done' }));
    const flight = (await waitFor(() => {
      const el = document.querySelector('[data-level-flight]');
      expect(el).not.toBeNull();
      return el;
    })) as HTMLElement;
    expect(within(flight).getByText('Silver brush').closest('[data-level]')).toHaveAttribute(
      'data-level',
      'silver',
    );
    expect(document.querySelector('[data-level-up]')).toBeNull();
    const strip = screen.getByRole('region', { name: 'My month' });
    expect(within(strip).getByText('Bronze brush')).toBeInTheDocument();
    await waitFor(() => expect(flights().length).toBeGreaterThan(0));
    act(() => flights().forEach((a) => a.finish()));
    await waitFor(() => expect(document.querySelector('[data-level-flight]')).toBeNull());
    expect(within(strip).getByText('Silver brush')).toBeInTheDocument();
    expect(strip.querySelector('[class*="animate-level-pulse"]')).not.toBeNull();
  });

  it("the flying level badge doesn't block taps (pointer-events none, no dialog)", async () => {
    stubAnimate();
    await open([
      task('t1', 'Beds', 30, { doneAt: '2026-01-01T08:00:00.000Z' }),
      task('t2', 'Bins', 30),
      task('t3', 'Desk', 10),
    ]);
    const bins = await screen.findByRole('article', { name: 'Bins' });
    await userEvent.click(within(bins).getByRole('button', { name: 'Done' }));
    const flight = (await waitFor(() => {
      const el = document.querySelector('[data-level-flight]');
      expect(el).not.toBeNull();
      return el;
    })) as HTMLElement;
    expect(flight.className).toContain('pointer-events-none');
    expect(screen.queryByRole('dialog')).toBeNull();
    const desk = screen.getByRole('article', { name: 'Desk' });
    await userEvent.click(within(desk).getByRole('button', { name: 'Done' }));
    expect(await within(desk).findByRole('button', { name: 'Undo' })).toBeInTheDocument();
  });

  it('Undo below the threshold shows no level flight', async () => {
    await open([
      task('t1', 'Beds', 30, { doneAt: '2026-01-01T08:00:00.000Z' }),
      task('t2', 'Bins', 30, { doneAt: '2026-01-01T09:00:00.000Z' }),
    ]);
    const bins = await screen.findByRole('article', { name: 'Bins' });
    expect(screen.getByText('Silver brush')).toBeInTheDocument();
    await userEvent.click(within(bins).getByRole('button', { name: 'Undo' }));
    expect(await screen.findByText('Bronze brush')).toBeInTheDocument();
    expect(document.querySelector('[data-level-flight]')).toBeNull();
    expect(screen.queryByText(/Level up/)).toBeNull();
  });

  it('reduced motion: no flight, badge switches at once, aria-live text present', async () => {
    stubMotion(true);
    stubAnimate();
    await open([
      task('t1', 'Beds', 30, { doneAt: '2026-01-01T08:00:00.000Z' }),
      task('t2', 'Bins', 30),
    ]);
    const bins = await screen.findByRole('article', { name: 'Bins' });
    await userEvent.click(within(bins).getByRole('button', { name: 'Done' }));
    const strip = screen.getByRole('region', { name: 'My month' });
    expect(await within(strip).findByText('Silver brush')).toBeInTheDocument();
    expect(document.querySelector('[data-level-flight]')).toBeNull();
    const live = screen.getByText('Level up: Silver brush');
    expect(live.closest('[aria-live]')).not.toBeNull();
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
    expect(screen.queryByText('+30')).toBeNull();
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

  it('no My colours button on My day', async () => {
    await open([task('t1', 'Beds', 30)]);
    await screen.findByRole('article', { name: 'Beds' });
    expect(screen.queryByRole('button', { name: 'My colours' })).not.toBeInTheDocument();
  });

  describe('identical copies', () => {
    const copies = (n: number, done: Record<number, string> = {}) =>
      Array.from({ length: n }, (_, i) =>
        task(`c${i + 1}`, 'Check-in', 35, {
          templateId: 'tc',
          ...(done[i + 1] && { doneAt: done[i + 1] }),
        }),
      );
    const card = () => screen.getByRole('article', { name: 'Check-in' });

    it('twelve copies show one card 0/12 done', async () => {
      await open(copies(12));
      await screen.findByRole('article', { name: 'Check-in' });
      expect(screen.getAllByRole('article')).toHaveLength(1);
      expect(within(card()).getByText('0/12 done')).toBeInTheDocument();
      expect(within(card()).getByText('35 min each')).toBeInTheDocument();
    });

    it('two single copies are two cards', async () => {
      await open(copies(2).map((t) => ({ ...t, single: true as const })));
      await screen.findAllByRole('article', { name: 'Check-in' });
      expect(screen.getAllByRole('article', { name: 'Check-in' })).toHaveLength(2);
      expect(screen.queryByText('0/2 done')).not.toBeInTheDocument();
    });

    it('Done ticks one copy → 1/12 and sends PUT for the first open id', async () => {
      const fetch = await open(copies(12, { 1: '2026-01-01T08:00:00.000Z' }));
      await screen.findByRole('article', { name: 'Check-in' });
      expect(within(card()).getByText('1/12 done')).toBeInTheDocument();
      await userEvent.click(within(card()).getByRole('button', { name: 'Done' }));
      expect(await within(card()).findByText('2/12 done')).toBeInTheDocument();
      await waitFor(() =>
        expect(fetch).toHaveBeenCalledWith(
          '/api/me/tasks/c2/done',
          expect.objectContaining({ method: 'PUT', body: JSON.stringify({ done: true }) }),
        ),
      );
    });

    it('Undo unticks the last done copy', async () => {
      const fetch = await open(
        copies(12, { 1: '2026-01-01T09:00:00.000Z', 2: '2026-01-01T08:00:00.000Z' }),
      );
      await screen.findByRole('article', { name: 'Check-in' });
      await userEvent.click(within(card()).getByRole('button', { name: 'Undo' }));
      expect(await within(card()).findByText('1/12 done')).toBeInTheDocument();
      await waitFor(() =>
        expect(fetch).toHaveBeenCalledWith(
          '/api/me/tasks/c1/done',
          expect.objectContaining({ method: 'PUT', body: JSON.stringify({ done: false }) }),
        ),
      );
    });

    it('the card moves to the done part only at 12/12', async () => {
      await open([...copies(2), task('t9', 'Bins', 30)]);
      await screen.findByRole('article', { name: 'Check-in' });
      await userEvent.click(within(card()).getByRole('button', { name: 'Done' }));
      expect(await within(card()).findByText('1/2 done')).toBeInTheDocument();
      expect(titles()).toEqual(['Check-in', 'Bins']);
      await userEvent.click(within(card()).getByRole('button', { name: 'Done' }));
      expect(await within(card()).findByText('2/2 done')).toBeInTheDocument();
      await waitFor(() => expect(titles()).toEqual(['Bins', 'Check-in']));
      expect(within(card()).queryByRole('button', { name: 'Done' })).not.toBeInTheDocument();
    });
  });

  it('Done moves the card after the open ones', async () => {
    await open([task('t1', 'Beds', 30), task('t2', 'Bins', 30), task('t3', 'Desk', 30)]);
    const beds = await screen.findByRole('article', { name: 'Beds' });
    await userEvent.click(within(beds).getByRole('button', { name: 'Done' }));
    await waitFor(() => expect(titles()).toEqual(['Bins', 'Desk', 'Beds']));
  });

  it('Undo moves it back', async () => {
    await open([
      task('t1', 'Beds', 30, { doneAt: '2026-01-01T08:00:00.000Z' }),
      task('t2', 'Bins', 30),
    ]);
    const beds = await screen.findByRole('article', { name: 'Beds' });
    expect(titles()).toEqual(['Bins', 'Beds']);
    await userEvent.click(within(beds).getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(titles()).toEqual(['Beds', 'Bins']));
  });

  it('special Done renders a flying star and the total updates after it lands', async () => {
    const flights = stubAnimate();
    await open([task('t1', 'Bins', 30, { special: true })]);
    const bins = await screen.findByRole('article', { name: 'Bins' });
    expect(await screen.findByRole('img', { name: 'Stars: 2' })).toBeInTheDocument();
    await userEvent.click(within(bins).getByRole('button', { name: 'Done' }));
    await waitFor(() => expect(document.querySelector('[data-star-flight]')).not.toBeNull());
    await within(bins).findByRole('button', { name: 'Undo' });
    expect(screen.getByRole('img', { name: 'Stars: 2' })).toBeInTheDocument();
    act(() => flights().forEach((a) => a.finish()));
    expect(await screen.findByRole('img', { name: 'Stars: 3' })).toBeInTheDocument();
    expect(document.querySelector('[data-star-flight]')).toBeNull();
  });

  it('reduced motion: no flying star, total updates at once', async () => {
    stubMotion(true);
    stubAnimate();
    await open([task('t1', 'Bins', 30, { special: true })]);
    const bins = await screen.findByRole('article', { name: 'Bins' });
    await screen.findByRole('img', { name: 'Stars: 2' });
    await userEvent.click(within(bins).getByRole('button', { name: 'Done' }));
    expect(await screen.findByRole('img', { name: 'Stars: 3' })).toBeInTheDocument();
    expect(document.querySelector('[data-star-flight]')).toBeNull();
  });

  it('the scale is a card with a success fill from the start (#253)', async () => {
    await open([task('t1', 'Beds', 30, {}), task('t2', 'Bins', 120)]);
    const bar = await scale();
    expect(bar.closest('[data-morph="card"]')).not.toBeNull();
    expect(bar.firstElementChild).toHaveClass('bg-success');
    // The stuck card's rounded top corners are filled with the page's own gradient
    expect(bar.closest('.sticky')).toHaveClass('stuck-corners');
  });

  it('desktop: greeting in the banner, progress bar sticky and before the date', async () => {
    await open([task('t1', 'Beds', 30)]);
    const bar = await screen.findByRole('progressbar');
    const heading = screen.getByRole('heading', { level: 1 });
    expect(screen.getByRole('banner').contains(heading)).toBe(true);
    const date = screen.getByRole('main').querySelector('p.text-fg-muted')!;
    expect(bar.compareDocumentPosition(date) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(bar.closest('.sticky')).not.toBeNull();
  });

  it('phone: greeting in the banner (#113), progress bar sticky and before the date', async () => {
    const width = window.innerWidth;
    window.innerWidth = 500;
    try {
      await open([task('t1', 'Beds', 30)]);
      const bar = await screen.findByRole('progressbar');
      const heading = screen.getByRole('heading', { level: 1 });
      expect(screen.getByRole('banner').contains(heading)).toBe(true);
      const date = screen.getByRole('main').querySelector('p.text-fg-muted')!;
      expect(bar.compareDocumentPosition(date) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      expect(bar.closest('.sticky')).not.toBeNull();
    } finally {
      window.innerWidth = width;
    }
  });
});

describe('General cleaning card', () => {
  beforeEach(() => {
    // jsdom has no <dialog> methods
    HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) {
      this.open = true;
    };
    HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) {
      this.open = false;
    };
  });
  const room = (extra: object = {}) => ({
    id: 'r305',
    number: '305',
    notes: [{ id: 'n1', date: today, by: 'Maria', text: 'Lamp flickers' }],
    ...extra,
  });
  const clean = (extra: object = {}) =>
    task('g1', '', 60, {
      kind: 'cleaning',
      single: true,
      templateId: 'tpl-general-cleaning',
      ...extra,
    });

  it('cleaning card without a room: Done disabled with Room not chosen yet', async () => {
    await open([clean()]);
    const card = await screen.findByRole('article');
    expect(within(card).getByRole('heading', { name: 'General cleaning' })).toBeInTheDocument();
    expect(within(card).getAllByText('Room not chosen yet').length).toBeGreaterThan(0);
    expect(within(card).getByRole('button', { name: /Done/ })).toBeDisabled();
  });

  it("the card shows the days since the room's last cleaning", async () => {
    const date = formatDate(addDays(parseDateLocal(today), -12));
    await open([clean({ roomId: 'r305', room: room({ lastCleaned: { date, by: 'Anna' } }) })]);
    const card = await screen.findByRole('article');
    expect(within(card).getByText('Room 305')).toBeInTheDocument();
    expect(within(card).getByText('12')).toBeInTheDocument();
  });

  it("Done on a cleaning card opens the notes window with the room's notes; Save note POSTs and shows it; Close closes", async () => {
    const fetch = await open([clean({ roomId: 'r305', room: room() })]);
    const user = userEvent.setup();
    const card = await screen.findByRole('article');
    await user.click(within(card).getByRole('button', { name: /Done/ }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Room 305 cleaned ✓')).toBeInTheDocument();
    expect(within(dialog).getByText('Lamp flickers')).toBeInTheDocument();
    await user.type(within(dialog).getByRole('textbox'), 'Window handle loose');
    await user.click(within(dialog).getByRole('button', { name: 'Save note' }));
    await waitFor(() => {
      const call = fetch.mock.calls.find(
        ([url, init]) => url === '/api/me/tasks/g1/note' && init?.method === 'POST',
      );
      expect(JSON.parse(call![1]!.body as string)).toEqual({ text: 'Window handle loose' });
    });
    expect(await within(dialog).findByText('Window handle loose')).toBeInTheDocument();
    expect(within(dialog).getByRole('textbox')).toHaveValue('');
    await user.click(within(dialog).getAllByRole('button', { name: 'Close' }).at(-1)!);
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('Undo sends done:false (no dialog)', async () => {
    const fetch = await open([
      clean({ roomId: 'r305', room: room(), doneAt: new Date().toISOString() }),
    ]);
    const user = userEvent.setup();
    const card = await screen.findByRole('article');
    await user.click(within(card).getByRole('button', { name: /Undo/ }));
    await waitFor(() => {
      const call = fetch.mock.calls.find(
        ([url, init]) => url === '/api/me/tasks/g1/done' && init?.method === 'PUT',
      );
      expect(JSON.parse(call![1]!.body as string)).toEqual({ done: false });
    });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
