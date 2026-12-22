import { addDays, formatDate, parseDateLocal, type TeamData, type TeamDayTask } from '@app/shared';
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

const tab = (name: string) => screen.getByRole('tab', { name: new RegExp(`^${name} `) });
const taskDrag = (id: string) => ({
  types: ['application/x-team-task'],
  getData: () => id,
  dropEffect: 'move',
});

async function menu(title: string, item: string) {
  const user = userEvent.setup();
  await user.click(screen.getByRole('button', { name: `Actions for ${title}` }));
  await user.click(screen.getByRole('menuitem', { name: item }));
}

describe('Planning board', () => {
  it('one tab per shown member with planned/scheduled label', async () => {
    await open();
    const strip = screen.getByRole('tablist', { name: 'Team members' });
    const tabs = within(strip).getAllByRole('tab');
    expect(tabs.map((x) => x.textContent)).toEqual([
      'Anna 0 min / 8 h',
      'Maria 1 h / 30 min',
      'Olga 20 min / 0 min',
    ]);
    expect(tab('Anna')).toHaveAttribute('aria-selected', 'true');
    expect(within(tab('Maria')).getByText('1 h / 30 min')).toHaveClass('text-danger');
    expect(within(tab('Anna')).getByText('0 min / 8 h')).not.toHaveClass('text-danger');
    expect(within(column('Day')).getByText('Windows')).toBeInTheDocument();
  });

  it("switching tab shows that member's tasks", async () => {
    await open();
    const user = userEvent.setup();
    expect(column('Anna')).toBeInTheDocument();
    expect(screen.queryByText('Bathrooms')).not.toBeInTheDocument();
    await user.click(tab('Maria'));
    expect(within(column('Maria')).getByText('Bathrooms')).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Anna' })).not.toBeInTheDocument();
    await user.click(tab('Olga'));
    expect(within(column('Olga')).getByText('Not scheduled')).toBeInTheDocument();
    expect(within(column('Olga')).getByText('Lobby')).toBeInTheDocument();
  });

  it('Today footer shows the column total and the whole-day total', async () => {
    await open();
    expect(within(column('Day')).getByText('Left: 30 min')).toBeInTheDocument();
    expect(within(column('Day')).getByText('Whole day: 1 h 50 min planned')).toBeInTheDocument();
  });

  it('dropping a day task on a tab label assigns it without switching tab', async () => {
    const fetch = await open();
    const dataTransfer = taskDrag('d1');
    fireEvent.dragOver(tab('Maria'), { dataTransfer });
    fireEvent.drop(tab('Maria'), { dataTransfer });
    expect(tab('Anna')).toHaveAttribute('aria-selected', 'true');
    expect(within(column('Day')).queryByText('Windows')).not.toBeInTheDocument();
    expect(tab('Maria')).toHaveTextContent('1 h 30 min / 30 min');
    await waitFor(() =>
      expect(bodyOf(sent(fetch, 'PATCH', `/team/days/${today}/tasks/d1`))).toEqual({
        memberId: 'm2',
      }),
    );
  });

  it('hovering a tab label while dragging opens it', async () => {
    await open();
    fireEvent.dragOver(tab('Maria'), { dataTransfer: taskDrag('d1') });
    expect(tab('Anna')).toHaveAttribute('aria-selected', 'true');
    await waitFor(() => expect(tab('Maria')).toHaveAttribute('aria-selected', 'true'), {
      timeout: 2000,
    });
    expect(within(column('Maria')).getByText('Bathrooms')).toBeInTheDocument();
  });

  it('dropping a panel task on Day unassigns it', async () => {
    const fetch = await open();
    await userEvent.setup().click(tab('Olga'));
    const dataTransfer = taskDrag('d2');
    fireEvent.dragOver(column('Day'), { dataTransfer });
    fireEvent.drop(column('Day'), { dataTransfer });
    expect(within(column('Day')).getByText('Lobby')).toBeInTheDocument();
    await waitFor(() =>
      expect(bodyOf(sent(fetch, 'PATCH', `/team/days/${today}/tasks/d2`))).toEqual({
        memberId: null,
      }),
    );
  });

  it("member headers show each member's level badge", async () => {
    const days = {
      [today]: TEAM.days[today]!.map((t) =>
        t.id === 'd3' ? { ...t, doneAt: '2026-01-01T08:00:00.000Z' } : t,
      ),
    };
    await open({ ...TEAM, days });
    expect(within(column('Anna')).getByText('Bronze brush')).toBeInTheDocument();
    await userEvent.setup().click(tab('Maria'));
    expect(within(column('Maria')).getByText('Golden brush')).toBeInTheDocument();
  });

  it("badge is the selected day's level", async () => {
    const yesterday = formatDate(addDays(parseDateLocal(today), -1));
    const done = '2026-01-01T08:00:00.000Z';
    const team: TeamData = {
      ...TEAM,
      days: {
        ...TEAM.days,
        [yesterday]: [{ ...task('y1', 'Beds', 420, 'm1'), doneAt: done }],
      },
      schedule: { ...TEAM.schedule, m1: { [today]: 8, [yesterday]: 8 } },
    };
    await open(team);
    expect(within(column('Anna')).getByText('Bronze brush')).toBeInTheDocument();
    await userEvent.setup().click(screen.getByRole('button', { name: 'Previous day' }));
    await waitFor(() =>
      expect(within(column('Anna')).getByText('Golden brush')).toBeInTheDocument(),
    );
  });

  it('library + sends POST and shows the copy', async () => {
    const fetch = await open();
    await userEvent
      .setup()
      .click(screen.getByRole('button', { name: 'Add Reception cleaning to day' }));
    expect(await within(column('Day')).findByText('Reception cleaning')).toBeInTheDocument();
    expect(bodyOf(sent(fetch, 'POST', `/team/days/${today}/tasks`))).toEqual({ templateId: 't1' });
  });

  it('Add another copies the task right after it (grouped ×2 in the panel)', async () => {
    const copy = { ...task('a1', 'Reception cleaning', 15, 'm1'), templateId: 't1' };
    const fetch = await open({
      ...TEAM,
      days: { [today]: [copy, task('a2', 'Windows', 30, 'm1'), task('d1', 'Lobby', 20)] },
    });
    await menu('Reception cleaning', 'Add another');
    await waitFor(() =>
      expect(
        within(column('Anna'))
          .getAllByRole('heading', { level: 4 })
          .map((h) => h.textContent),
      ).toEqual(['Reception cleaning', 'Windows']),
    );
    expect(within(column('Anna')).getByRole('spinbutton', { name: /^Number of / })).toHaveValue(2);
    expect(bodyOf(sent(fetch, 'POST', `/team/days/${today}/tasks`))).toEqual({
      templateId: 't1',
      memberId: 'm1',
      index: 1,
    });
  });

  it('Add another is not offered when the template is gone', async () => {
    await open();
    await userEvent.setup().click(screen.getByRole('button', { name: 'Actions for Windows' }));
    expect(screen.queryByRole('menuitem', { name: 'Add another' })).not.toBeInTheDocument();
  });

  it('Assign to (menu) moves it and the header load updates', async () => {
    const fetch = await open();
    expect(within(column('Anna')).getByText('0 min / 8 h')).toBeInTheDocument();
    await menu('Windows', 'Assign to Anna');
    expect(within(column('Anna')).getByText('Windows')).toBeInTheDocument();
    expect(within(column('Day')).queryByText('Windows')).not.toBeInTheDocument();
    expect(within(column('Anna')).getAllByText('30 min / 8 h').length).toBeGreaterThan(0);
    await waitFor(() =>
      expect(bodyOf(sent(fetch, 'PATCH', `/team/days/${today}/tasks/d1`))).toEqual({
        memberId: 'm1',
      }),
    );
  });

  it('over hours shows the red state', async () => {
    await open();
    await userEvent.setup().click(tab('Maria'));
    const maria = column('Maria');
    expect(within(maria).getByText('1 h / 30 min')).toBeInTheDocument();
    expect(within(maria).getByText('Overloaded')).toBeInTheDocument();
    expect(within(maria).getByRole('progressbar')).toHaveAttribute('data-over', 'true');
  });

  it('drop event with a template id copies and assigns (panel and tab label)', async () => {
    const fetch = await open();
    const dataTransfer = { types: [TEMPLATE_DRAG], getData: () => 't1', dropEffect: 'copy' };
    fireEvent.dragOver(column('Anna'), { dataTransfer });
    fireEvent.drop(column('Anna'), { dataTransfer });
    expect(await within(column('Anna')).findByText('Reception cleaning')).toBeInTheDocument();
    expect(bodyOf(sent(fetch, 'POST', `/team/days/${today}/tasks`))).toEqual({
      templateId: 't1',
      memberId: 'm1',
    });
    fireEvent.dragOver(tab('Maria'), { dataTransfer });
    fireEvent.drop(tab('Maria'), { dataTransfer });
    await waitFor(() =>
      expect(
        fetch.mock.calls
          .filter(
            ([url, init]) => url === `/api/team/days/${today}/tasks` && init?.method === 'POST',
          )
          .map(([, init]) => JSON.parse(init!.body as string) as unknown),
      ).toContainEqual({ templateId: 't1', memberId: 'm2' }),
    );
  });

  it('unassign returns it to Day', async () => {
    const fetch = await open();
    await userEvent.setup().click(tab('Olga'));
    await menu('Lobby', 'Unassign');
    expect(within(column('Day')).getByText('Lobby')).toBeInTheDocument();
    await waitFor(() =>
      expect(bodyOf(sent(fetch, 'PATCH', `/team/days/${today}/tasks/d2`))).toEqual({
        memberId: null,
      }),
    );
  });

  it('removes one from the day', async () => {
    const fetch = await open();
    await userEvent.setup().click(tab('Maria'));
    await menu('Windows', 'Remove from day');
    expect(screen.queryByText('Windows')).not.toBeInTheDocument();
    await waitFor(() => expect(sent(fetch, 'DELETE', `/team/days/${today}/tasks/d1`)).toBeTruthy());
  });

  it('no board card (Day or member panel) has a done checkbox', async () => {
    await open();
    expect(within(column('Day')).queryByRole('checkbox')).not.toBeInTheDocument();
    await userEvent.setup().click(tab('Maria'));
    expect(within(column('Maria')).queryByRole('checkbox')).not.toBeInTheDocument();
  });

  it('nobody scheduled shows a hint with a link to Schedule', async () => {
    await open({ ...TEAM, days: {}, schedule: {} });
    const hint = screen.getByText(/^Nobody scheduled — set hours in/);
    expect(hint).toHaveTextContent('Nobody scheduled — set hours in Schedule');
    expect(within(hint).getByRole('link', { name: 'Schedule' })).toHaveAttribute(
      'href',
      '/team/schedule',
    );
    expect(screen.queryByRole('tablist', { name: 'Team members' })).not.toBeInTheDocument();
  });
});

describe('Day column groups identical copies', () => {
  const copies = Array.from({ length: 10 }, (_, i) => ({
    ...task(`c${i + 1}`, 'Reception cleaning', 15),
    templateId: 't1',
  }));
  const GROUPED: TeamData = { ...TEAM, days: { [today]: [task('d1', 'Windows', 30), ...copies] } };
  const day = () => column('Day');
  const card = () =>
    within(day()).getByRole('heading', { name: 'Reception cleaning' }).closest('li')!;
  const deleted = (fetch: ReturnType<typeof mockApp>) =>
    fetch.mock.calls
      .filter(([, init]) => init?.method === 'DELETE')
      .map(([url]) => String(url).split('/').pop());

  it('ten copies show as one card with the stepper at 10 and no ×10 badge', async () => {
    await open(GROUPED);
    expect(within(day()).getAllByRole('heading', { name: 'Reception cleaning' })).toHaveLength(1);
    expect(
      within(card()).getByRole('spinbutton', { name: 'Number of Reception cleaning' }),
    ).toHaveValue(10);
    expect(within(card()).queryByText('×10')).not.toBeInTheDocument();
    // The title uses the full width (clamped to 2 lines), not a one-line truncate.
    const title = within(card()).getByRole('heading', { name: 'Reception cleaning' });
    expect(title).toHaveClass('line-clamp-2');
    expect(title).not.toHaveClass('truncate');
  });

  it('a single Day card shows only +', async () => {
    await open(GROUPED);
    const windows = within(day()).getByRole('heading', { name: 'Windows' }).closest('li')!;
    expect(within(windows).getByRole('button', { name: 'One more Windows' })).toBeInTheDocument();
    expect(within(windows).queryByRole('spinbutton')).not.toBeInTheDocument();
    expect(within(windows).queryByRole('button', { name: 'One fewer Windows' })).toBeNull();
    expect(within(windows).queryByText('×1')).not.toBeInTheDocument();
  });

  it("the stepper sits in a right-aligned wrapper at the card's bottom", async () => {
    await open(GROUPED);
    const windows = within(day()).getByRole('heading', { name: 'Windows' }).closest('li')!;
    const title = within(windows).getByRole('heading', { name: 'Windows' });
    const plus = within(windows).getByRole('button', { name: 'One more Windows' });
    const wrapper = plus.parentElement!;
    expect(wrapper).toHaveClass('ml-auto');
    expect(title.parentElement!.contains(wrapper)).toBe(false);
  });

  it('+ adds a copy and then − and the number appear', async () => {
    const one = { ...task('r1', 'Reception cleaning', 15), templateId: 't1' };
    const fetch = await open({ ...TEAM, days: { [today]: [one] } });
    const user = userEvent.setup();
    await user.click(within(card()).getByRole('button', { name: 'One more Reception cleaning' }));
    await waitFor(() =>
      expect(within(card()).getByRole('spinbutton', { name: /^Number of / })).toHaveValue(2),
    );
    expect(
      within(card()).getByRole('spinbutton', { name: 'Number of Reception cleaning' }),
    ).toHaveValue(2);
    expect(bodyOf(sent(fetch, 'POST', `/team/days/${today}/tasks`))).toEqual({
      templateId: 't1',
      index: 1,
    });
    await user.click(within(card()).getByRole('button', { name: 'One fewer Reception cleaning' }));
    expect(within(card()).queryByRole('spinbutton')).not.toBeInTheDocument();
    expect(
      within(card()).getByRole('button', { name: 'One more Reception cleaning' }),
    ).toBeInTheDocument();
  });

  it('− stops at 1 (disabled), no DELETE', async () => {
    const two = [1, 2].map((i) => ({
      ...task(`r${i}`, 'Reception cleaning', 15),
      templateId: 't1',
    }));
    const fetch = await open({ ...TEAM, days: { [today]: two } });
    const user = userEvent.setup();
    const input = within(card()).getByRole('spinbutton', { name: 'Number of Reception cleaning' });
    await user.clear(input);
    await user.type(input, '0{Enter}');
    expect(within(card()).queryByRole('spinbutton')).not.toBeInTheDocument();
    expect(within(day()).getByRole('heading', { name: 'Reception cleaning' })).toBeInTheDocument();
    await waitFor(() => expect(deleted(fetch)).toEqual(['r2']));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('+ sends POST count 1, − sends DELETE of the last copy', async () => {
    const fetch = await open(GROUPED);
    const user = userEvent.setup();
    await user.click(within(card()).getByRole('button', { name: 'One more Reception cleaning' }));
    await waitFor(() =>
      expect(within(card()).getByRole('spinbutton', { name: /^Number of / })).toHaveValue(11),
    );
    expect(bodyOf(sent(fetch, 'POST', `/team/days/${today}/tasks`))).toEqual({
      templateId: 't1',
      index: 11,
    });
    await user.click(within(card()).getByRole('button', { name: 'One fewer Reception cleaning' }));
    expect(within(card()).getByRole('spinbutton', { name: /^Number of / })).toHaveValue(10);
    await waitFor(() => expect(deleted(fetch)).toEqual(['n1']));
  });

  it('typing 4 on ×10 deletes six copies', async () => {
    const fetch = await open(GROUPED);
    const user = userEvent.setup();
    const input = within(card()).getByRole('spinbutton', { name: 'Number of Reception cleaning' });
    await user.clear(input);
    await user.type(input, '4{Enter}');
    expect(within(card()).getByRole('spinbutton', { name: /^Number of / })).toHaveValue(4);
    await waitFor(() => expect(deleted(fetch)).toEqual(['c5', 'c6', 'c7', 'c8', 'c9', 'c10']));
  });

  it('dragging the ×10 group to an employee assigns all 10', async () => {
    const fetch = await open(GROUPED);
    const ids = Array.from({ length: 10 }, (_, i) => `c${i + 1}`).join(',');
    const setData = vi.fn();
    fireEvent.dragStart(card(), { dataTransfer: { setData } });
    expect(setData).toHaveBeenCalledWith('application/x-team-task', ids);
    fireEvent.drop(column('Anna'), { dataTransfer: taskDrag(ids) });
    expect(
      within(day()).queryByRole('heading', { name: 'Reception cleaning' }),
    ).not.toBeInTheDocument();
    await waitFor(() =>
      expect(
        fetch.mock.calls.filter(
          ([, init]) =>
            init?.method === 'PATCH' &&
            (init.body as string) === JSON.stringify({ memberId: 'm1' }),
        ),
      ).toHaveLength(10),
    );
  });

  it('Assign all to Maria moves every copy', async () => {
    const fetch = await open(GROUPED);
    await menu('Reception cleaning', 'Assign all to Maria');
    expect(
      within(day()).queryByRole('heading', { name: 'Reception cleaning' }),
    ).not.toBeInTheDocument();
    await waitFor(() =>
      expect(
        fetch.mock.calls.filter(
          ([, init]) =>
            init?.method === 'PATCH' &&
            (init.body as string) === JSON.stringify({ memberId: 'm2' }),
        ),
      ).toHaveLength(10),
    );
  });

  it('the Day footer total follows the count', async () => {
    await open(GROUPED);
    expect(within(day()).getByText('Left: 3 h')).toBeInTheDocument();
    const user = userEvent.setup();
    const input = within(card()).getByRole('spinbutton', { name: 'Number of Reception cleaning' });
    await user.clear(input);
    await user.type(input, '4{Enter}');
    expect(within(day()).getByText('Left: 1 h 30 min')).toBeInTheDocument();
  });
});

describe('member panel groups identical copies', () => {
  const copies = Array.from({ length: 12 }, (_, i) => ({
    ...task(`c${i + 1}`, 'Reception cleaning', 15, 'm2'),
    templateId: 't1',
    ...(i === 0 && { doneAt: '2026-01-01T08:00:00.000Z' }),
  }));
  const GROUPED: TeamData = { ...TEAM, days: { [today]: [...TEAM.days[today]!, ...copies] } };
  const card = () =>
    within(column('Maria')).getByRole('heading', { name: 'Reception cleaning' }).closest('li')!;
  const patches = (fetch: ReturnType<typeof mockApp>, memberId: string | null) =>
    fetch.mock.calls.filter(
      ([, init]) =>
        init?.method === 'PATCH' && (init.body as string) === JSON.stringify({ memberId }),
    );

  it('member panel groups copies with 1/12 done', async () => {
    await open(GROUPED);
    await userEvent.setup().click(tab('Maria'));
    expect(
      within(column('Maria')).getAllByRole('heading', { name: 'Reception cleaning' }),
    ).toHaveLength(1);
    expect(within(card()).getByRole('spinbutton', { name: /^Number of / })).toHaveValue(12);
    expect(within(card()).getByText('1/12 done')).toBeInTheDocument();
    expect(within(card()).queryByRole('checkbox')).not.toBeInTheDocument();
  });

  it("dragging the member's group to Day moves all open copies (done stay)", async () => {
    const fetch = await open(GROUPED);
    await userEvent.setup().click(tab('Maria'));
    const ids = Array.from({ length: 11 }, (_, i) => `c${i + 2}`).join(',');
    const setData = vi.fn();
    fireEvent.dragStart(card(), { dataTransfer: { setData } });
    expect(setData).toHaveBeenCalledWith('application/x-team-task', ids);
    fireEvent.drop(column('Day'), { dataTransfer: taskDrag(ids) });
    expect(
      within(column('Maria')).getAllByRole('heading', { name: 'Reception cleaning' }),
    ).toHaveLength(1);
    expect(within(card()).queryByRole('spinbutton')).not.toBeInTheDocument();
    await waitFor(() => expect(patches(fetch, null)).toHaveLength(11));
  });

  it('Unassign all moves every copy back to Day', async () => {
    const fetch = await open(GROUPED);
    await userEvent.setup().click(tab('Maria'));
    await menu('Reception cleaning', 'Unassign all');
    expect(
      within(column('Maria')).queryByRole('heading', { name: 'Reception cleaning' }),
    ).not.toBeInTheDocument();
    await waitFor(() => expect(patches(fetch, null)).toHaveLength(12));
  });
});

describe('one per card (single)', () => {
  it('two copies of a one-per-card task show as two cards without a stepper', async () => {
    const bar = (id: string, memberId?: string) => ({
      ...task(id, 'Minibar', 10, memberId),
      templateId: 't1',
      single: true as const,
    });
    await open({
      ...TEAM,
      days: { [today]: [bar('s1'), bar('s2'), bar('s3', 'm2'), bar('s4', 'm2')] },
    });
    const day = column('Day');
    expect(within(day).getAllByRole('heading', { name: 'Minibar' })).toHaveLength(2);
    expect(within(day).queryByText('×2')).not.toBeInTheDocument();
    expect(within(day).queryByRole('button', { name: 'One more Minibar' })).not.toBeInTheDocument();
    expect(within(day).queryByRole('spinbutton')).not.toBeInTheDocument();
    await userEvent.setup().click(tab('Maria'));
    const maria = column('Maria');
    expect(within(maria).getAllByRole('heading', { name: 'Minibar' })).toHaveLength(2);
    expect(
      within(maria).queryByRole('button', { name: 'One more Minibar for Maria' }),
    ).not.toBeInTheDocument();
  });
});

describe('member stepper moves copies from and to the Day pool', () => {
  const pool = Array.from({ length: 10 }, (_, i) => ({
    ...task(`c${i + 1}`, 'Reception cleaning', 15),
    templateId: 't1',
  }));
  const mine = { ...task('k1', 'Reception cleaning', 15, 'm2'), templateId: 't1' };
  const POOLED: TeamData = { ...TEAM, days: { [today]: [...TEAM.days[today]!, ...pool, mine] } };
  const cardIn = (name: string) =>
    within(column(name)).queryByRole('heading', { name: 'Reception cleaning' })?.closest('li');
  const moved = (fetch: ReturnType<typeof mockApp>, memberId: string | null) =>
    fetch.mock.calls
      .filter(
        ([, init]) =>
          init?.method === 'PATCH' && (init.body as string) === JSON.stringify({ memberId }),
      )
      .map(([url]) => String(url).split('/').pop());

  it("+ on Maria's card moves a copy from Day: Day ×10 → ×9, Maria ×1 → ×2", async () => {
    const fetch = await open(POOLED);
    const user = userEvent.setup();
    await user.click(tab('Maria'));
    await user.click(
      within(cardIn('Maria')!).getByRole('button', {
        name: 'One more Reception cleaning for Maria',
      }),
    );
    expect(within(cardIn('Maria')!).getByRole('spinbutton', { name: /^Number of / })).toHaveValue(
      2,
    );
    expect(within(cardIn('Day')!).getByRole('spinbutton', { name: /^Number of / })).toHaveValue(9);
    await waitFor(() => expect(moved(fetch, 'm2')).toEqual(['c10']));
    expect(sent(fetch, 'POST', `/team/days/${today}/tasks`)).toBeUndefined();
  });

  it('− returns one to Day', async () => {
    const mine2 = { ...task('k2', 'Reception cleaning', 15, 'm2'), templateId: 't1' };
    const fetch = await open({ ...POOLED, days: { [today]: [...POOLED.days[today]!, mine2] } });
    const user = userEvent.setup();
    await user.click(tab('Maria'));
    await user.click(
      within(cardIn('Maria')!).getByRole('button', {
        name: 'One fewer Reception cleaning for Maria',
      }),
    );
    expect(within(cardIn('Day')!).getByRole('spinbutton', { name: /^Number of / })).toHaveValue(11);
    expect(within(cardIn('Maria')!).queryByText('×2')).not.toBeInTheDocument();
    await waitFor(() => expect(moved(fetch, null)).toEqual(['k2']));
    expect(fetch.mock.calls.some(([, init]) => init?.method === 'DELETE')).toBe(false);
  });

  it('employee card at 1 shows only +; − stops at 1', async () => {
    const fetch = await open(POOLED);
    const user = userEvent.setup();
    await user.click(tab('Maria'));
    const maria = () => cardIn('Maria')!;
    expect(within(maria()).queryByRole('spinbutton')).not.toBeInTheDocument();
    expect(
      within(maria()).queryByRole('button', { name: 'One fewer Reception cleaning for Maria' }),
    ).toBeNull();
    await user.click(
      within(maria()).getByRole('button', { name: 'One more Reception cleaning for Maria' }),
    );
    const input = within(maria()).getByRole('spinbutton', {
      name: 'Number of Reception cleaning for Maria',
    });
    expect(input).toHaveValue(2);
    await user.clear(input);
    await user.type(input, '0{Enter}');
    expect(cardIn('Maria')).toBeTruthy();
    expect(within(maria()).queryByRole('spinbutton')).not.toBeInTheDocument();
    expect(within(cardIn('Day')!).getByRole('spinbutton', { name: /^Number of / })).toHaveValue(10);
    await waitFor(() => expect(moved(fetch, null)).toHaveLength(1));
  });

  it('+ with an empty pool creates a copy for Maria (POST with memberId)', async () => {
    const fetch = await open({ ...TEAM, days: { [today]: [...TEAM.days[today]!, mine] } });
    const user = userEvent.setup();
    await user.click(tab('Maria'));
    await user.click(
      within(cardIn('Maria')!).getByRole('button', {
        name: 'One more Reception cleaning for Maria',
      }),
    );
    await waitFor(() =>
      expect(within(cardIn('Maria')!).getByRole('spinbutton', { name: /^Number of / })).toHaveValue(
        2,
      ),
    );
    expect(bodyOf(sent(fetch, 'POST', `/team/days/${today}/tasks`))).toMatchObject({
      templateId: 't1',
      memberId: 'm2',
    });
    expect(cardIn('Day')).toBeFalsy();
  });

  it('typing 5 moves four from Day', async () => {
    const mine2 = { ...task('k2', 'Reception cleaning', 15, 'm2'), templateId: 't1' };
    const fetch = await open({ ...POOLED, days: { [today]: [...POOLED.days[today]!, mine2] } });
    const user = userEvent.setup();
    await user.click(tab('Maria'));
    const input = within(cardIn('Maria')!).getByRole('spinbutton', {
      name: 'Number of Reception cleaning for Maria',
    });
    await user.clear(input);
    await user.type(input, '5{Enter}');
    expect(within(cardIn('Maria')!).getByRole('spinbutton', { name: /^Number of / })).toHaveValue(
      5,
    );
    expect(within(cardIn('Day')!).getByRole('spinbutton', { name: /^Number of / })).toHaveValue(7);
    expect(tab('Maria')).toHaveTextContent('Maria 2 h 15 min / 30 min');
    await waitFor(() => expect(moved(fetch, 'm2')).toEqual(['c8', 'c9', 'c10']));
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
  const ROOMS = [
    { id: 'r210', number: '210' },
    { id: 'r305', number: '305' },
  ];
  const clean = (id: string, roomId?: string): TeamDayTask => ({
    ...task(id, '', 60),
    templateId: 'tpl-general-cleaning',
    single: true,
    kind: 'cleaning',
    ...(roomId && { roomId }),
  });
  const BUILT_IN = {
    id: 'tpl-general-cleaning',
    title: '',
    description: '',
    minutes: 60,
    points: 60,
    single: true as const,
    kind: 'cleaning' as const,
  };
  async function openWith(days: TeamDayTask[], extra: object = {}) {
    window.history.replaceState(null, '', '/team');
    const team = { ...TEAM, templates: [BUILT_IN, ...TEAM.templates], days: { [today]: days } };
    const fetch = mockApp('admin', stockFixture({ team, rooms: ROOMS, ...extra }));
    const { default: App } = await import('../../App');
    render(<App />);
    await screen.findByRole('region', { name: 'Day' });
    return fetch;
  }

  it('a cleaning card shows Choose a room; picking 305 sends PATCH roomId and the card shows 305', async () => {
    const fetch = await openWith([clean('g1')]);
    const user = userEvent.setup();
    const day = column('Day');
    expect(within(day).getByRole('heading', { name: 'General cleaning' })).toBeInTheDocument();
    await user.click(within(day).getByRole('button', { name: /Choose a room/ }));
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: /^305/ }));
    await waitFor(() =>
      expect(bodyOf(sent(fetch, 'PATCH', `/team/days/${today}/tasks/g1`))).toEqual({
        roomId: 'r305',
      }),
    );
    expect(
      within(column('Day')).getByRole('heading', { name: 'General cleaning · 305' }),
    ).toBeInTheDocument();
  });

  it('a room on another card that day is disabled in the picker', async () => {
    await openWith([clean('g1', 'r305'), clean('g2')]);
    const user = userEvent.setup();
    await user.click(within(column('Day')).getByRole('button', { name: /Choose a room/ }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByRole('button', { name: /^305/ })).toBeDisabled();
    expect(within(dialog).getByText('on another card')).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: /^210/ })).toBeEnabled();
  });

  it('a card with room 305 shows 12 days (yellow) since its last cleaning', async () => {
    const date = formatDate(addDays(parseDateLocal(today), -12));
    await openWith([clean('g1', 'r305')], {
      cleanings: { r305: [{ date, by: 'Anna' }] },
      settings: { ...stockFixture().settings, cleanGreenDays: 10, cleanYellowDays: 20 },
    });
    const days = within(column('Day')).getByText('12');
    expect(days).toHaveClass('text-status-yellow');
  });

  it('the built-in task has no Delete', async () => {
    await openWith([]);
    const lib = screen.getByRole('list', { name: 'Library' });
    expect(within(lib).getByRole('heading', { name: 'General cleaning' })).toBeInTheDocument();
    expect(
      within(lib).queryByRole('button', { name: /Delete General cleaning/ }),
    ).not.toBeInTheDocument();
    // #074: delete lives in the task editor, not on the card
    expect(
      within(lib).queryByRole('button', { name: /Delete Reception cleaning/ }),
    ).not.toBeInTheDocument();
  });
});

describe('Day column (no automatic daily plan, #048)', () => {
  const tomorrow = formatDate(addDays(parseDateLocal(today), 1));

  it('tomorrow starts empty: no fill request, no "Repeats" line', async () => {
    const fetch = await open();
    expect(within(column('Day')).queryByText('Repeats on the next days')).not.toBeInTheDocument();
    await userEvent.setup().click(screen.getByRole('button', { name: 'Next day' }));
    expect(
      await within(column('Day')).findByText('No tasks for this day yet.'),
    ).toBeInTheDocument();
    expect(sent(fetch, 'POST', `/team/days/${tomorrow}/open`)).toBeUndefined();
  });

  const copies = Array.from({ length: 4 }, (_, i) => ({
    ...task(`c${i + 1}`, 'Reception cleaning', 15),
    templateId: 't1',
  }));
  const grey = (text: string) => within(column('Day')).getByText(text).closest('li')!;

  it("assigning a copy leaves a grey 'assigned to Maria' card in Day, not draggable, no stepper", async () => {
    await open({ ...TEAM, days: { [today]: copies } });
    await menu('Reception cleaning', 'Assign to Maria');
    const card = grey('Reception cleaning · Maria');
    expect(card).not.toHaveAttribute('draggable', 'true');
    expect(card).toHaveClass('bg-surface-2');
    expect(within(card).queryByRole('spinbutton')).not.toBeInTheDocument();
    expect(within(card).queryByRole('button', { name: /One more/ })).not.toBeInTheDocument();
    expect(card).toHaveAttribute('title', 'Assigned to Maria');
    const pool = within(column('Day'))
      .getByRole('heading', { name: 'Reception cleaning' })
      .closest('li')!;
    expect(within(pool).getByRole('spinbutton', { name: /^Number of / })).toHaveValue(3);
  });

  it('a task fully assigned still shows in Day (grey)', async () => {
    const assigned = copies.map((x) => ({ ...x, memberId: 'm2' }));
    await open({ ...TEAM, days: { [today]: [task('d1', 'Windows', 30), ...assigned] } });
    expect(
      within(column('Day')).queryByRole('heading', { name: 'Reception cleaning' }),
    ).not.toBeInTheDocument();
    expect(grey('Reception cleaning ×4 · Maria')).toBeInTheDocument();
    expect(within(column('Day')).getByText('Left: 30 min')).toBeInTheDocument();
  });

  it('Apply for tomorrow asks before replacing and posts copy-to-next', async () => {
    const tomorrow = formatDate(addDays(parseDateLocal(today), 1));
    const copied = [
      task('c1', 'Windows', 30),
      task('c2', 'Lobby', 20),
      task('c3', 'Bathrooms', 60),
    ];
    const route: Route = (method, path) => {
      if (method === 'POST' && path === `/team/days/${today}/copy-to-next`)
        return { status: 200, body: { tasks: copied } };
    };
    const fetch = await open(
      { ...TEAM, days: { ...TEAM.days, [tomorrow]: [task('o1', 'Old', 5)] } },
      route,
    );
    const user = userEvent.setup();
    const button = within(column('Day')).getByRole('button', { name: 'Apply for tomorrow' });
    await user.click(button);
    expect(
      await screen.findByText('Tomorrow already has 1 tasks. Replace them?'),
    ).toBeInTheDocument();
    expect(sent(fetch, 'POST', `/team/days/${today}/copy-to-next`)).toBeUndefined();
    await user.click(screen.getByRole('button', { name: 'Replace' }));
    await waitFor(() =>
      expect(sent(fetch, 'POST', `/team/days/${today}/copy-to-next`)).toBeDefined(),
    );
    expect(await screen.findByText('Copied 3 tasks to tomorrow')).toBeInTheDocument();
  });

  it('Apply for tomorrow sends without asking when tomorrow is empty', async () => {
    const fetch = await open(TEAM, (method, path) => {
      if (method === 'POST' && path === `/team/days/${today}/copy-to-next`)
        return { status: 200, body: { tasks: [task('c1', 'Windows', 30)] } };
    });
    const user = userEvent.setup();
    await user.click(within(column('Day')).getByRole('button', { name: 'Apply for tomorrow' }));
    await waitFor(() =>
      expect(sent(fetch, 'POST', `/team/days/${today}/copy-to-next`)).toBeDefined(),
    );
  });
});

describe('Day header (#071)', () => {
  it('has two rows: title + Apply for tomorrow, then Templates + Save as template', async () => {
    await open(TEAM);
    const col = within(column('Day'));
    const row = (name: string) => col.getByRole('button', { name }).closest('[data-row]');
    const first = row('Apply for tomorrow');
    const second = row('Templates');
    expect(first?.getAttribute('data-row')).toBe('1');
    expect(second?.getAttribute('data-row')).toBe('2');
    expect(row('Save as template')).toBe(second);
    expect(first?.textContent).toContain('Day');
    const buttons = second!.querySelectorAll('button');
    expect(buttons[0]).toBe(col.getByRole('button', { name: 'Templates' }));
    expect(buttons[1]).toBe(col.getByRole('button', { name: 'Save as template' }));
  });
});

describe('Day templates', () => {
  const tpl = {
    id: 'dt1',
    name: 'Short day',
    tasks: [task('x', 'Windows', 10), task('y', 'Lobby', 5)],
  };

  it('Save as template names and saves the day', async () => {
    const fetch = await open(TEAM, (method, path) => {
      if (method === 'POST' && path === '/team/day-templates')
        return { status: 201, body: { id: 'dt1', name: 'Short day', tasks: [] } };
    });
    const user = userEvent.setup();
    await user.click(within(column('Day')).getByRole('button', { name: 'Save as template' }));
    await user.type(screen.getByLabelText('Name'), 'Short day');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(sent(fetch, 'POST', '/team/day-templates')).toBeDefined());
    expect(bodyOf(sent(fetch, 'POST', '/team/day-templates'))).toEqual({
      name: 'Short day',
      date: today,
    });
    expect(await within(column('Day')).findByText('Template: Short day')).toBeInTheDocument();
  });

  describe('Save as template on a templated day (#079)', () => {
    const differs = { ...tpl, tasks: [task('x', 'Windows', 10)] };
    const same = {
      ...tpl,
      tasks: [
        task('d1', 'Windows', 30),
        task('d2', 'Lobby', 20, 'm3'),
        task('d3', 'Bathrooms', 60, 'm2'),
      ].map(({ id: _i, memberId: _m, ...rest }) => rest),
    };

    it('a changed day offers Update and Save as new; Update overwrites it', async () => {
      const fetch = await open(
        { ...TEAM, dayTemplates: [differs], dayTemplateOf: { [today]: 'dt1' } },
        (method, path) => {
          if (method === 'PATCH' && path === '/team/day-templates/dt1')
            return { status: 200, body: differs };
        },
      );
      const user = userEvent.setup();
      await user.click(within(column('Day')).getByRole('button', { name: 'Save as template' }));
      expect(screen.getByText('This day differs from ‘Short day’.')).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'Update ‘Short day’' }));
      await waitFor(() =>
        expect(bodyOf(sent(fetch, 'PATCH', '/team/day-templates/dt1'))).toEqual({
          fromDate: today,
        }),
      );
      expect(await screen.findByText('Template updated')).toBeInTheDocument();
    });

    it('Save as new creates a second template and the day shows it', async () => {
      const fetch = await open(
        { ...TEAM, dayTemplates: [differs], dayTemplateOf: { [today]: 'dt1' } },
        (method, path) => {
          if (method === 'POST' && path === '/team/day-templates')
            return { status: 201, body: { id: 'dt2', name: 'Other', tasks: [] } };
        },
      );
      const user = userEvent.setup();
      await user.click(within(column('Day')).getByRole('button', { name: 'Save as template' }));
      expect(screen.getByLabelText('Name')).toHaveValue('');
      await user.type(screen.getByLabelText('Name'), 'Other');
      await user.click(screen.getByRole('button', { name: 'Save as new' }));
      await waitFor(() =>
        expect(bodyOf(sent(fetch, 'POST', '/team/day-templates'))).toEqual({
          name: 'Other',
          date: today,
        }),
      );
      expect(await within(column('Day')).findByText('Template: Other')).toBeInTheDocument();
    });

    it('an unchanged templated day shows the plain name dialog', async () => {
      await open({ ...TEAM, dayTemplates: [same], dayTemplateOf: { [today]: 'dt1' } });
      const user = userEvent.setup();
      await user.click(within(column('Day')).getByRole('button', { name: 'Save as template' }));
      expect(screen.queryByText(/This day differs/)).not.toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Save' })).toBeInTheDocument();
    });

    it('a day without a template shows the plain name dialog', async () => {
      await open(TEAM);
      const user = userEvent.setup();
      await user.click(within(column('Day')).getByRole('button', { name: 'Save as template' }));
      expect(screen.queryByText(/This day differs/)).not.toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Save' })).toBeInTheDocument();
    });
  });

  it('a taken name is shown under the field', async () => {
    await open(TEAM, (method, path) => {
      if (method === 'POST' && path === '/team/day-templates')
        return {
          status: 400,
          body: { error: { code: 'bad_request', message: 'taken', details: { nameTaken: true } } },
        };
    });
    const user = userEvent.setup();
    await user.click(within(column('Day')).getByRole('button', { name: 'Save as template' }));
    await user.type(screen.getByLabelText('Name'), 'Short day');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('A template with this name already exists')).toBeInTheDocument();
  });

  it('choosing a template asks before replacing open tasks, then plans them', async () => {
    const fetch = await open({ ...TEAM, dayTemplates: [tpl] }, (method, path) => {
      if (method === 'POST' && path === `/team/days/${today}/apply-template`)
        return { status: 200, body: { tasks: tpl.tasks } };
    });
    const user = userEvent.setup();
    await user.click(within(column('Day')).getByRole('button', { name: 'Templates' }));
    await user.click(screen.getByRole('menuitem', { name: 'Short day' }));
    expect(
      await screen.findByText("Replace the day's open tasks with ‘Short day’?"),
    ).toBeInTheDocument();
    expect(sent(fetch, 'POST', `/team/days/${today}/apply-template`)).toBeUndefined();
    await user.click(screen.getByRole('button', { name: 'Replace' }));
    await waitFor(() =>
      expect(bodyOf(sent(fetch, 'POST', `/team/days/${today}/apply-template`))).toEqual({
        templateId: 'dt1',
      }),
    );
    expect(await screen.findByText('‘Short day’: 2 tasks planned')).toBeInTheDocument();
  });

  it('the footer shows the chosen template with Edit (rename, update from day) and Delete', async () => {
    const fetch = await open(
      { ...TEAM, dayTemplates: [tpl], dayTemplateOf: { [today]: 'dt1' } },
      (method, path) => {
        if (method === 'PATCH' && path === '/team/day-templates/dt1')
          return { status: 200, body: { ...tpl, name: 'Quick' } };
        if (method === 'DELETE' && path === '/team/day-templates/dt1') return { status: 204 };
      },
    );
    const user = userEvent.setup();
    const day = column('Day');
    expect(within(day).getByText('Template: Short day')).toBeInTheDocument();
    await user.click(within(day).getByRole('button', { name: 'Edit template' }));
    const name = screen.getByLabelText('Name');
    await user.clear(name);
    await user.type(name, 'Quick');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(bodyOf(sent(fetch, 'PATCH', '/team/day-templates/dt1'))).toEqual({ name: 'Quick' }),
    );
    expect(await within(day).findByText('Template: Quick')).toBeInTheDocument();

    await user.click(within(day).getByRole('button', { name: 'Edit template' }));
    await user.click(screen.getByRole('button', { name: 'Update from this day' }));
    await user.click(screen.getByRole('button', { name: 'Update' }));
    await waitFor(() =>
      expect(
        bodyOf(fetch.mock.calls.filter(([, i]) => i?.method === 'PATCH').at(-1) as never),
      ).toEqual({
        fromDate: today,
      }),
    );

    await user.click(within(day).getByRole('button', { name: 'Delete template' }));
    await user.click(await screen.findByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(sent(fetch, 'DELETE', '/team/day-templates/dt1')).toBeDefined());
    await waitFor(() => expect(within(day).queryByText(/^Template:/)).not.toBeInTheDocument());
  });
});

describe("Editing a card's time", () => {
  const copies = Array.from({ length: 5 }, (_, i) => ({
    ...task(`e${i + 1}`, 'Reception cleaning', 30, 'm2'),
    templateId: 't1',
  }));
  const EDIT: TeamData = { ...TEAM, days: { [today]: copies } };

  it("editing Maria's ×5 card to 35 min updates the card and her load", async () => {
    const fetch = await open(EDIT);
    const user = userEvent.setup();
    await user.click(tab('Maria'));
    const card = within(column('Maria'))
      .getByRole('heading', { name: 'Reception cleaning' })
      .closest('li')!;
    await user.click(within(card).getByRole('button', { name: '30 min' }));
    const input = within(card).getByRole('spinbutton', { name: 'Time per task, minutes' });
    await user.clear(input);
    await user.type(input, '35{Enter}');
    expect(within(card).getByText('35 min')).toBeInTheDocument();
    expect(within(card).getByText('35 pts')).toBeInTheDocument();
    expect(tab('Maria')).toHaveTextContent('2 h 55 min');
    await waitFor(() =>
      expect(sent(fetch, 'PATCH', `/team/days/${today}/tasks/minutes`)).toBeTruthy(),
    );
    expect(bodyOf(sent(fetch, 'PATCH', `/team/days/${today}/tasks/minutes`))).toEqual({
      ids: ['e1', 'e2', 'e3', 'e4', 'e5'],
      minutes: 35,
    });
  });
});

describe('Task colours (#053)', () => {
  it("a coloured task's Day card shows its colour", async () => {
    await open({
      ...TEAM,
      templates: [{ ...TEAM.templates[0]!, color: 'green' }],
      days: {
        [today]: [{ ...task('d1', 'Windows', 30), templateId: 't1' }, task('d2', 'Lobby', 20)],
      },
    });
    const card = within(column('Day')).getByText('Windows').closest('li')!;
    expect(card.className).toMatch(/status-green/);
    expect(within(column('Day')).getByText('Lobby').closest('li')!.className).not.toMatch(
      /status-/,
    );
    const lib = screen.getByRole('list', { name: 'Library' });
    expect(within(lib).getByText('Reception cleaning').closest('li')!.className).toMatch(
      /status-green/,
    );
  });
});

describe('Member colours (#054)', () => {
  it("Maria's tab and grey card use her colour", async () => {
    await open({
      ...TEAM,
      members: TEAM.members.map((m) => (m.id === 'm2' ? { ...m, color: 'pink' } : m)),
    });
    const tab = screen.getByRole('tab', { name: /Maria/ });
    expect(tab.innerHTML).toMatch(/status-pink/);
    expect(screen.getByRole('tab', { name: /Anna/ }).innerHTML).not.toMatch(/status-/);
    const grey = within(column('Day'))
      .getByText(/Bathrooms/)
      .closest('li')!;
    expect(grey.className).toMatch(/status-pink/);
    expect(within(column('Day')).getByText(/Lobby/).closest('li')!.className).not.toMatch(
      /status-/,
    );
  });
});

describe('Last-done badge (#069)', () => {
  it("a tracked task's Day card shows the last-done badge; untracked ones don't", async () => {
    const done = formatDate(addDays(parseDateLocal(today), -4));
    const copy = (id: string, templateId: string): TeamDayTask => ({
      ...task(id, templateId === 't1' ? 'Tracked' : 'Plain', 10),
      templateId,
    });
    await open({
      members: [{ id: 'm2', name: 'Maria' }],
      templates: [
        { id: 't1', title: 'Tracked', description: '', minutes: 10, points: 10, everyDays: 3 },
        { id: 't2', title: 'Plain', description: '', minutes: 10, points: 10 },
      ],
      days: {
        [done]: [{ ...copy('o1', 't1'), memberId: 'm2', doneAt: '2026-01-01T10:00:00.000Z' }],
        [today]: [copy('d1', 't1'), copy('d2', 't2')],
      },
      schedule: {},
    });
    const day = column('Day');
    expect(within(day).getAllByText('Done 4 days ago · Maria')).toHaveLength(1);
    expect(within(day).getByText('4')).toHaveClass('text-status-yellow');
    const plain = within(day).getByText('Plain').closest('li')!;
    expect(within(plain).queryByText(/Done|Never done/)).toBeNull();
  });
});

describe('dropping a day task on the Library removes it from the day (#075)', () => {
  beforeEach(() => {
    // jsdom has no <dialog> methods
    HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) {
      this.open = true;
    };
    HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) {
      this.open = false;
    };
  });
  const copies = Array.from({ length: 3 }, (_, i) => ({
    ...task(`c${i + 1}`, 'Reception cleaning', 15, 'm2'),
    templateId: 't1',
    ...(i === 0 && { doneAt: '2026-01-01T08:00:00.000Z' }),
  }));
  const LIBRARY: TeamData = {
    ...TEAM,
    templates: [
      ...TEAM.templates,
      { id: 't2', title: 'Lobby polish', description: '', minutes: 10, points: 10 },
    ],
    days: {
      [today]: [
        ...TEAM.days[today]!,
        { ...task('dd', 'Done one', 5), doneAt: '2026-01-01T08:00:00.000Z' },
        ...copies,
      ],
    },
  };
  const library = () => screen.getByRole('list', { name: 'Library' });
  const deleted = (fetch: ReturnType<typeof mockApp>) =>
    fetch.mock.calls
      .filter(([, init]) => init?.method === 'DELETE')
      .map(([url]) => String(url).split('/').pop());
  const dropOn = (el: HTMLElement, ids: string) => {
    fireEvent.dragOver(el, { dataTransfer: taskDrag(ids) });
    fireEvent.drop(el, { dataTransfer: taskDrag(ids) });
  };

  it('dropping a one-copy day task on the Library removes it from the day without a confirm', async () => {
    const fetch = await open(LIBRARY);
    dropOn(library(), 'd1');
    expect(within(column('Day')).queryByText('Windows')).not.toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await waitFor(() => expect(deleted(fetch)).toEqual(['d1']));
  });

  it('dropping a group card on the Library asks to confirm, then removes every open copy; done copies stay', async () => {
    const fetch = await open(LIBRARY);
    const user = userEvent.setup();
    await user.click(tab('Maria'));
    const card = within(column('Maria'))
      .getByRole('heading', { name: 'Reception cleaning' })
      .closest('li')!;
    const setData = vi.fn();
    fireEvent.dragStart(card, { dataTransfer: { setData } });
    expect(setData).toHaveBeenCalledWith('application/x-team-task', 'c2,c3');
    dropOn(library(), 'c2,c3');
    const confirm = await screen.findByRole('dialog');
    expect(
      within(confirm).getByText('Remove all 2 × Reception cleaning from the day?'),
    ).toBeInTheDocument();
    await user.click(within(confirm).getByRole('button', { name: 'Remove all from day' }));
    await waitFor(() => expect(deleted(fetch)).toEqual(['c2', 'c3']));
    expect(
      within(column('Maria')).getAllByRole('heading', { name: 'Reception cleaning' }),
    ).toHaveLength(1);
  });

  it('a done task dropped on the Library stays', async () => {
    const fetch = await open(LIBRARY);
    dropOn(library(), 'dd');
    expect(within(column('Day')).getByText('Done one')).toBeInTheDocument();
    await new Promise((r) => setTimeout(r, 50));
    expect(deleted(fetch)).toEqual([]);
  });

  it('dropping a template card on another library card still reorders, not removes', async () => {
    const fetch = await open(LIBRARY);
    const items = () => within(library()).getAllByRole('listitem');
    const dataTransfer = { types: [TEMPLATE_DRAG], getData: () => 't2', dropEffect: 'move' };
    fireEvent.dragOver(items()[0]!, { dataTransfer });
    fireEvent.drop(items()[0]!, { dataTransfer });
    expect(items()[0]).toHaveTextContent('Lobby polish');
    await new Promise((r) => setTimeout(r, 50));
    expect(deleted(fetch)).toEqual([]);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  describe('Day card "→" (#077)', () => {
    const arrow = (name: string) =>
      within(column('Day')).getByRole('button', { name: `Assign to ${name}` });

    it('assigns it last to the open member tab', async () => {
      const fetch = await open();
      const user = userEvent.setup();
      await user.click(tab('Maria'));
      await user.click(arrow('Maria'));
      const text = within(column('Maria')).getByRole('list').textContent!;
      expect(text.indexOf('Bathrooms')).toBeGreaterThanOrEqual(0);
      expect(text.indexOf('Windows')).toBeGreaterThan(text.indexOf('Bathrooms'));
      await waitFor(() =>
        expect(bodyOf(sent(fetch, 'PATCH', `/team/days/${today}/tasks/d1`))).toEqual({
          memberId: 'm2',
        }),
      );
    });

    it("a group card's → sends one copy; the rest stay in the Day", async () => {
      const group = Array.from({ length: 3 }, (_, i) => ({
        ...task(`g${i + 1}`, 'Reception cleaning', 15),
        templateId: 't1',
      }));
      await open({ ...TEAM, days: { [today]: group } });
      await userEvent.setup().click(arrow('Anna'));
      const pool = within(column('Day'))
        .getByRole('heading', { name: 'Reception cleaning' })
        .closest('li')!;
      expect(within(pool).getByRole('spinbutton', { name: /^Number of / })).toHaveValue(2);
      expect(within(column('Day')).getByText('Reception cleaning · Anna')).toBeInTheDocument();
    });

    it('switching tabs retargets it', async () => {
      await open();
      expect(arrow('Anna')).toBeInTheDocument();
      await userEvent.setup().click(tab('Maria'));
      expect(arrow('Maria')).toBeInTheDocument();
      expect(
        within(column('Day')).queryByRole('button', { name: 'Assign to Anna' }),
      ).not.toBeInTheDocument();
    });

    it('is not offered without member tabs', async () => {
      await open({ ...TEAM, schedule: {}, days: { [today]: [task('d1', 'Windows', 30)] } });
      expect(
        within(column('Day')).queryByRole('button', { name: /^Assign to / }),
      ).not.toBeInTheDocument();
    });
  });
});
