import { describe, expect, it } from 'vitest';
import { addDays, formatDate, parseDateLocal } from './dates';
import { teamLevelsSchema, teamSchema, templateSchema } from './schemas';
import {
  CLEANING_TEMPLATE_ID,
  cleaningTemplate,
  dayMatchesTemplate,
  dayProgress,
  lastDone,
  lastDoneLevel,
  levelFor,
  memberDay,
  memberLoad,
  monthScore,
  dayScore,
  normalizeLook,
  normalizeSalute,
  normalizeTeam,
  placeDayTask,
  SALUTE_PALETTES,
  pruneTeam,
  scalePoints,
  suggestPoints,
  TEAM_HISTORY_DAYS,
  unassigned,
  toDayTemplateTask,
  type TeamDayTask,
  type TeamData,
  localizeTask,
  retitleTemplate,
} from './team';

const shift = (d: string, n: number) => formatDate(addDays(parseDateLocal(d), n));

const task = (id: string, extra: Partial<TeamDayTask> = {}): TeamDayTask => ({
  id,
  title: id,
  description: '',
  minutes: 30,
  points: 30,
  ...extra,
});

const emptyTeam = (): TeamData => ({ members: [], templates: [], days: {}, schedule: {} });

describe('suggestPoints', () => {
  it('35 min regular → 35, special → 53', () => {
    expect(suggestPoints(35, false)).toBe(35);
    expect(suggestPoints(35, true)).toBe(53);
  });
});

describe('dayProgress', () => {
  it('percent by minutes, stars count done specials, allDone false for no tasks', () => {
    const tasks = [
      task('a', { minutes: 30, points: 30, doneAt: '2026-12-01T10:00:00Z' }),
      task('b', { minutes: 60, points: 90, special: true, doneAt: '2026-12-01T11:00:00Z' }),
      task('c', { minutes: 10, points: 15, special: true }),
    ];
    expect(dayProgress(tasks)).toEqual({
      totalMinutes: 100,
      doneMinutes: 90,
      percent: 90,
      points: 120,
      stars: 1,
      allDone: false,
    });
    expect(dayProgress([])).toEqual({
      totalMinutes: 0,
      doneMinutes: 0,
      percent: 0,
      points: 0,
      stars: 0,
      allDone: false,
    });
    expect(dayProgress([task('a', { doneAt: 'x' })]).allDone).toBe(true);
  });
});

describe('memberDay / unassigned', () => {
  it('splits a day by member in order', () => {
    const team = emptyTeam();
    team.days['2026-12-01'] = [
      task('a', { memberId: 'm1' }),
      task('b'),
      task('c', { memberId: 'm1' }),
      task('d', { memberId: 'm2' }),
    ];
    expect(memberDay(team, '2026-12-01', 'm1').map((t) => t.id)).toEqual(['a', 'c']);
    expect(unassigned(team, '2026-12-01').map((t) => t.id)).toEqual(['b']);
    expect(memberDay(team, '2026-12-02', 'm1')).toEqual([]);
  });
});

describe('memberLoad', () => {
  it('over when minutes > hours × 60', () => {
    const team = emptyTeam();
    team.schedule = { m1: { '2026-12-01': 1 } };
    team.days['2026-12-01'] = [task('a', { memberId: 'm1', minutes: 60 })];
    expect(memberLoad(team, '2026-12-01', 'm1')).toEqual({ minutes: 60, hours: 1, over: false });
    team.days['2026-12-01'].push(task('b', { memberId: 'm1', minutes: 1 }));
    expect(memberLoad(team, '2026-12-01', 'm1')).toEqual({ minutes: 61, hours: 1, over: true });
    expect(memberLoad(team, '2026-12-02', 'm1')).toEqual({ minutes: 0, hours: 0, over: false });
  });
});

describe('monthScore', () => {
  it('only this month, only done tasks: points and stars', () => {
    const team = emptyTeam();
    team.schedule = { m1: { '2026-12-01': 2 } };
    const done = { memberId: 'm1', doneAt: '2026-12-01T10:00:00Z' };
    team.days = {
      '2026-11-30': [task('old', { ...done, points: 500 })],
      '2026-12-01': [
        task('a', { ...done, points: 60 }),
        task('b', { ...done, points: 30, special: true }),
        task('c', { memberId: 'm1', points: 40 }),
        task('d', { memberId: 'm2', points: 40, doneAt: 'x' }),
      ],
      '2026-12-03': [task('later', { ...done, points: 70 })],
    };
    expect(monthScore(team, 'm1', '2026-12-02')).toEqual({ points: 90, stars: 1 });
    expect(monthScore(team, 'm3', '2026-12-02')).toEqual({ points: 0, stars: 0 });
  });
});

describe('dayScore', () => {
  const done = { memberId: 'm1', doneAt: '2026-12-01T10:00:00Z' };

  it('dayScore: points over scheduled minutes, capped', () => {
    const team = emptyTeam();
    team.schedule = { m1: { '2026-11-30': 8, '2026-12-01': 2 } };
    team.days = {
      '2026-11-30': [task('old', { ...done, points: 500 })],
      '2026-12-01': [
        task('a', { ...done, points: 60 }),
        task('b', { ...done, points: 30, special: true }),
        task('c', { memberId: 'm1', points: 40 }),
        task('d', { memberId: 'm2', points: 40, doneAt: 'x' }),
      ],
    };
    expect(dayScore(team, 'm1', '2026-12-01')).toEqual({
      points: 90,
      stars: 1,
      possible: 120,
      ratio: 0.75,
      level: 'silver',
    });
    team.days['2026-12-01']!.push(task('e', { ...done, points: 500 }));
    expect(dayScore(team, 'm1', '2026-12-01')).toMatchObject({ ratio: 1, level: 'gold' });
  });

  it('no hours → assigned points are the base', () => {
    const team = emptyTeam();
    team.days['2026-12-01'] = [
      task('a', { ...done, points: 30 }),
      task('b', { memberId: 'm1', points: 70 }),
    ];
    expect(dayScore(team, 'm1', '2026-12-01')).toEqual({
      points: 30,
      stars: 0,
      possible: 100,
      ratio: 0.3,
      level: 'bronze',
    });
  });

  it('nothing → bronze 0', () => {
    expect(dayScore(emptyTeam(), 'm1', '2026-12-01')).toEqual({
      points: 0,
      stars: 0,
      possible: 0,
      ratio: 0,
      level: 'bronze',
    });
  });

  it('custom thresholds', () => {
    const team = emptyTeam();
    team.schedule = { m1: { '2026-12-01': 1 } };
    team.days['2026-12-01'] = [task('a', { ...done, points: 39 })];
    expect(dayScore(team, 'm1', '2026-12-01').level).toBe('silver');
    expect(dayScore(team, 'm1', '2026-12-01', { silver: 70, gold: 90 }).level).toBe('bronze');
  });
});

describe('levelFor', () => {
  it('0.59 bronze, 0.6 silver, 0.85 gold, custom thresholds', () => {
    expect(levelFor(0)).toBe('bronze');
    expect(levelFor(0.59)).toBe('bronze');
    expect(levelFor(0.6)).toBe('silver');
    expect(levelFor(0.85)).toBe('gold');
    expect(levelFor(0.6, { silver: 70, gold: 90 })).toBe('bronze');
    expect(levelFor(0.9, { silver: 70, gold: 90 })).toBe('gold');
  });
});

describe('normalizeTeam', () => {
  it('a day pointing to a missing template is dropped', () => {
    const tasks = [{ title: 'T', description: '', minutes: 5, points: 5, special: false }];
    const team = {
      ...emptyTeam(),
      dayTemplates: [{ id: 'dt', name: 'Short', tasks }],
      dayTemplateOf: { '2026-12-01': 'dt', '2026-12-02': 'gone' },
    } as unknown as TeamData;
    const out = normalizeTeam(team);
    expect(out.dayTemplates).toEqual([
      { id: 'dt', name: 'Short', tasks: [{ title: 'T', description: '', minutes: 5, points: 5 }] },
    ]);
    expect(out.dayTemplateOf).toEqual({ '2026-12-01': 'dt' });
    expect(normalizeTeam(emptyTeam())).not.toHaveProperty('dayTemplates');
  });

  it('drops empty days and 0 hours', () => {
    const team = {
      members: [{ id: 'm1', name: 'A', archived: false }],
      templates: [{ id: 't', title: 'T', description: '', minutes: 5, points: 5, special: false }],
      days: { '2026-12-01': [], '2026-12-02': [task('a', { special: false } as never)] },
      schedule: { m1: { '2026-12-01': 0, '2026-12-02': 8, '2026-12-03': -1 }, m2: { x: 0 } },
    } as unknown as TeamData;
    expect(normalizeTeam(team)).toEqual({
      members: [{ id: 'm1', name: 'A' }],
      templates: [
        cleaningTemplate(),
        { id: 't', title: 'T', description: '', minutes: 5, points: 5 },
      ],
      days: { '2026-12-02': [task('a')] },
      schedule: { m1: { '2026-12-02': 8 } },
    });
  });

  it('normalizeTeam keeps single only when true', () => {
    const tpl = { id: 't', title: 'T', description: '', minutes: 5, points: 5 };
    const team = {
      members: [],
      templates: [
        { ...tpl, single: false },
        { ...tpl, id: 'u', single: true },
      ],
      days: { '2026-12-02': [task('a', { single: false } as never), task('b', { single: true })] },
      schedule: {},
    } as unknown as TeamData;
    const n = normalizeTeam(team);
    expect(n.templates).toEqual([cleaningTemplate(), tpl, { ...tpl, id: 'u', single: true }]);
    expect(n.days['2026-12-02']).toEqual([task('a'), task('b', { single: true })]);
    expect(
      teamSchema.parse({ ...team, templates: [{ ...tpl, single: 'yes' }] }).templates[0]!.single,
    ).toBeUndefined();
  });

  it('normalizeTeam ensures exactly one built-in cleaning template', () => {
    const tpl = { id: 't', title: 'T', description: '', minutes: 5, points: 5 };
    const empty = { members: [], templates: [tpl], days: {}, schedule: {} } as TeamData;
    const added = normalizeTeam(empty).templates;
    expect(added).toEqual([cleaningTemplate(), tpl]);
    expect(added[0]).toMatchObject({
      id: CLEANING_TEMPLATE_ID,
      kind: 'cleaning',
      title: '',
      minutes: 60,
      points: 60,
      single: true,
    });
    // a renamed built-in stays (single forced on); a second one becomes ordinary
    const renamed = { ...cleaningTemplate(), title: 'Deep clean', single: undefined };
    const twice = normalizeTeam({
      ...empty,
      templates: [tpl, renamed, { ...tpl, id: 'x', kind: 'cleaning' }],
    }).templates;
    expect(twice).toEqual([tpl, { ...renamed, single: true }, { ...tpl, id: 'x' }]);
    // roomId and kind on day tasks: kept on a cleaning task only
    const days = normalizeTeam({
      ...empty,
      days: {
        '2026-12-02': [
          task('a', { kind: 'cleaning', roomId: 'r1' }),
          task('b', { roomId: 'r2' }),
          task('c', { kind: 'other' as never }),
        ],
      },
    }).days['2026-12-02'];
    expect(days).toEqual([task('a', { kind: 'cleaning', roomId: 'r1' }), task('b'), task('c')]);
    expect(
      teamSchema.parse({ ...empty, templates: [{ ...tpl, kind: 'nope' }] }).templates[0]!.kind,
    ).toBeUndefined();
  });
});

describe('normalizeSalute', () => {
  it('normalize drops theme/empty salute', () => {
    expect(normalizeSalute({ text: '  ', colors: 'theme', off: false } as never)).toBeUndefined();
    expect(normalizeSalute({})).toBeUndefined();
    expect(normalizeSalute({ text: ' Super, Anna! ', colors: 'gold' })).toEqual({
      text: 'Super, Anna!',
      colors: 'gold',
    });
    expect(normalizeSalute({ off: true, colors: 'junk' } as never)).toEqual({ off: true });
    const team = {
      members: [
        { id: 'a', name: 'A', salute: { text: '', colors: 'theme' } },
        { id: 'b', name: 'B', salute: { colors: 'rainbow' } },
      ],
      templates: [],
      days: {},
      schedule: {},
    } as unknown as TeamData;
    expect(normalizeTeam(team).members).toEqual([
      { id: 'a', name: 'A' },
      { id: 'b', name: 'B', salute: { colors: 'rainbow' } },
    ]);
    expect(SALUTE_PALETTES.gold.length).toBeGreaterThan(1);
  });

  it('teamSchema keeps a valid salute and drops a bad one', () => {
    const parsed = teamSchema.parse({
      members: [
        { id: 'a', name: 'A', salute: { text: 'Hi', colors: 'pink', off: true } },
        { id: 'b', name: 'B', salute: 'junk' },
      ],
    });
    expect(parsed.members).toEqual([
      { id: 'a', name: 'A', salute: { text: 'Hi', colors: 'pink', off: true } },
      { id: 'b', name: 'B' },
    ]);
  });
});

describe('normalizeLook', () => {
  it('normalizeLook keeps a known lang and drops an unknown one', () => {
    expect(normalizeLook({ lang: 'ru' })).toEqual({ lang: 'ru' });
    expect(normalizeLook({ lang: 'en', palette: 'lagoon' })).toEqual({
      lang: 'en',
      palette: 'lagoon',
    });
    expect(normalizeLook({ lang: 'de' })).toBeUndefined();
    expect(normalizeLook({ lang: 5, theme: 'dark' })).toEqual({ theme: 'dark' });
  });

  it('#150 normalizeLook stores only what differs from light Aurora', () => {
    expect(normalizeLook({ palette: 'aurora', theme: 'light' })).toBeUndefined();
    expect(normalizeLook({ palette: 'graphite', theme: 'dark' })).toEqual({
      palette: 'graphite',
      theme: 'dark',
    });
  });

  it('#150 normalizeLook drops the removed themes and palettes', () => {
    for (const theme of ['aurora', 'system']) expect(normalizeLook({ theme })).toBeUndefined();
    for (const palette of ['violet', 'ocean', 'berry', 'forest', 'sunset'])
      expect(normalizeLook({ palette })).toBeUndefined();
  });

  it('teamSchema keeps a member look lang and drops a bad one', () => {
    const member = (look: object) =>
      teamSchema.parse({ members: [{ id: 'm', name: 'M', look }], templates: [], days: {} })
        .members[0]?.look;
    expect(member({ lang: 'et', theme: 'dark' })).toEqual({ lang: 'et', theme: 'dark' });
    expect(member({ lang: 'de', theme: 'dark' })).toEqual({ theme: 'dark' });
  });
});

describe('pruneTeam', () => {
  it('keeps 400 days', () => {
    const today = '2026-12-02';
    const keep = shift(today, -TEAM_HISTORY_DAYS);
    const old = shift(keep, -1);
    const team = emptyTeam();
    team.days = { [old]: [task('a')], [keep]: [task('b')] };
    team.schedule = { m1: { [old]: 8, [keep]: 8 } };
    const pruned = pruneTeam(team, today);
    expect(Object.keys(pruned.days)).toEqual([keep]);
    expect(pruned.schedule).toEqual({ m1: { [keep]: 8 } });
    expect(TEAM_HISTORY_DAYS).toBe(400);
  });
});

describe('team schemas', () => {
  it('templateSchema rejects 0 minutes', () => {
    expect(templateSchema.safeParse({ title: 'T', minutes: 0, points: 0 }).success).toBe(false);
    expect(templateSchema.parse({ title: 'T', minutes: 5, points: 5 })).toMatchObject({
      description: '',
    });
  });

  it('teamLevelsSchema rejects silver ≥ gold', () => {
    expect(teamLevelsSchema.safeParse({ silver: 85, gold: 85 }).success).toBe(false);
    expect(teamLevelsSchema.safeParse({ silver: 60, gold: 85 }).success).toBe(true);
  });

  it('teamSchema fills in absent sections and fails a damaged one (#178)', () => {
    expect(teamSchema.safeParse({ members: [], days: 'junk' }).success).toBe(false);
    const parsed = teamSchema.parse({ members: [{ id: 'm', name: 'A' }] });
    expect(parsed).toEqual({
      members: [{ id: 'm', name: 'A' }],
      templates: [],
      days: {},
      schedule: {},
    });
  });
});

describe('placeDayTask', () => {
  const task = (id: string, memberId?: string): TeamDayTask => ({
    id,
    title: id,
    description: '',
    minutes: 10,
    points: 10,
    ...(memberId && { memberId }),
  });
  const ids = (tasks: TeamDayTask[]) => tasks.map((t) => `${t.id}:${t.memberId ?? '-'}`);
  const day = [task('a'), task('b', 'm1'), task('c'), task('d', 'm1')];

  it('appends to the owner list by default', () => {
    expect(ids(placeDayTask(day, task('a', 'm1')))).toEqual(['b:m1', 'c:-', 'd:m1', 'a:m1']);
  });

  it('puts it before the index-th task of its owner, the task itself left out', () => {
    expect(ids(placeDayTask(day, task('a', 'm1'), 1))).toEqual(['b:m1', 'c:-', 'a:m1', 'd:m1']);
    expect(ids(placeDayTask(day, task('d', 'm1'), 0))).toEqual(['a:-', 'd:m1', 'b:m1', 'c:-']);
    expect(ids(placeDayTask(day, task('c'), 0))).toEqual(['c:-', 'a:-', 'b:m1', 'd:m1']);
  });

  it('adds a new task and leaves the input alone', () => {
    expect(ids(placeDayTask(day, task('n'), 1))).toEqual(['a:-', 'b:m1', 'n:-', 'c:-', 'd:m1']);
    expect(day).toHaveLength(4);
  });
});

describe('scalePoints', () => {
  it('30→35 gives 35; never below 1', () => {
    expect(scalePoints(30, 30, 35)).toBe(35);
    expect(scalePoints(10, 30, 35)).toBe(12);
    expect(scalePoints(1, 30, 1)).toBe(1);
    expect(scalePoints(0, 30, 35)).toBe(1);
  });
});

describe('lastDone', () => {
  const team = (days: TeamData['days']): TeamData =>
    ({ members: [], templates: [], days, schedule: {} }) as unknown as TeamData;

  it('lastDone finds the latest done copy on or before today', () => {
    const t = team({
      '2026-03-01': [
        task('a', { templateId: 'T', doneAt: '2026-03-01T09:00:00Z', memberId: 'm1' }),
      ],
      '2026-03-05': [
        task('b', { templateId: 'T', doneAt: '2026-03-05T08:00:00Z', memberId: 'm1' }),
        task('c', { templateId: 'T', doneAt: '2026-03-05T12:00:00Z', memberId: 'm2' }),
        task('d', { templateId: 'T' }),
        task('e', { templateId: 'U', doneAt: '2026-03-05T13:00:00Z' }),
      ],
      '2026-03-09': [task('f', { templateId: 'T', doneAt: '2026-03-09T08:00:00Z' })],
    });
    expect(lastDone(t, 'T', '2026-03-07')).toEqual({ date: '2026-03-05', memberId: 'm2' });
    expect(lastDone(t, 'T', '2026-03-05')).toEqual({ date: '2026-03-05', memberId: 'm2' });
    expect(lastDone(t, 'T', '2026-03-02')).toEqual({ date: '2026-03-01', memberId: 'm1' });
    expect(lastDone(t, 'T', '2026-02-28')).toBeUndefined();
    expect(lastDone(t, 'none', '2026-03-07')).toBeUndefined();
  });

  it('lastDoneLevel is green up to N days, yellow on N+1, red after, red when never', () => {
    expect(lastDoneLevel('2026-03-01', '2026-03-08', 7)).toEqual({ days: 7, color: 'green' });
    expect(lastDoneLevel('2026-03-01', '2026-03-09', 7)).toEqual({ days: 8, color: 'yellow' });
    expect(lastDoneLevel('2026-03-01', '2026-03-10', 7)).toEqual({ days: 9, color: 'red' });
    expect(lastDoneLevel(undefined, '2026-03-10', 7)).toEqual({ days: null, color: 'red' });
  });
});

describe('dayMatchesTemplate (#079)', () => {
  const day = [task('a'), task('b', { minutes: 10, points: 10 })];
  const tpl = { id: 't', name: 'T', tasks: day.map(toDayTemplateTask) };

  it('same tasks in order (ids, people, done state ignored) -> true', () => {
    const other = day.map((x, i) => ({
      ...x,
      id: `z${i}`,
      memberId: 'm1',
      doneAt: '2026-03-10T05:00',
    }));
    expect(dayMatchesTemplate(other, tpl)).toBe(true);
  });

  it('reordered, added, removed or edited minutes -> false', () => {
    expect(dayMatchesTemplate([day[1]!, day[0]!], tpl)).toBe(false);
    expect(dayMatchesTemplate([...day, task('c')], tpl)).toBe(false);
    expect(dayMatchesTemplate([day[0]!], tpl)).toBe(false);
    expect(dayMatchesTemplate([day[0]!, { ...day[1]!, minutes: 11 }], tpl)).toBe(false);
  });
});

describe('#195: an emptied task description', () => {
  const tpl = { id: 't', title: 'T', description: 'A', minutes: 5, points: 5 };
  const copy = { id: 'c', templateId: 't', title: 'T', description: 'A', minutes: 5, points: 5 };

  it('leaves nothing on the template or its day copies, even after earlier edits', () => {
    const edited = { ...tpl, descriptions: { en: 'B' } };
    const cleared = retitleTemplate(edited, { description: '' }, 'en');
    expect(localizeTask(cleared, cleared, 'en').description).toBe('');
    expect(localizeTask(copy, cleared, 'en').description).toBe('');
  });

  it('keeps a base written in another language', () => {
    const translated = { ...tpl, descriptions: { ru: 'A', en: 'B' } };
    const cleared = retitleTemplate(translated, { description: '' }, 'en');
    expect(cleared.description).toBe('A');
    expect(cleared.descriptions).toEqual({ ru: 'A' });
  });
});
