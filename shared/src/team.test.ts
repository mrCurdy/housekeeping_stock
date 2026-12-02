import { describe, expect, it } from 'vitest';
import { addDays, formatDate, parseDateLocal } from './dates';
import { teamLevelsSchema, teamSchema, templateSchema } from './schemas';
import {
  CLEANING_TEMPLATE_ID,
  cleaningTemplate,
  dayProgress,
  levelFor,
  memberDay,
  memberLoad,
  monthScore,
  dayScore,
  normalizeLook,
  normalizeSalute,
  normalizeTeam,
  placeDayTask,
  planFor,
  planFromDay,
  SALUTE_PALETTES,
  pruneTeam,
  suggestPoints,
  TEAM_HISTORY_DAYS,
  unassigned,
  type TeamDayTask,
  type TeamData,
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
    expect(normalizeLook({ lang: 'en', palette: 'forest' })).toEqual({
      lang: 'en',
      palette: 'forest',
    });
    expect(normalizeLook({ lang: 'de' })).toBeUndefined();
    expect(normalizeLook({ lang: 5, theme: 'dark' })).toEqual({ theme: 'dark' });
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

  it('teamSchema is lenient for backups', () => {
    const parsed = teamSchema.parse({ members: [{ id: 'm', name: 'A' }], days: 'junk' });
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

describe('daily plan', () => {
  it('planFor picks the latest version on or before the day', () => {
    const plans = [
      { from: '2026-12-01', templateIds: ['a', 'b'] },
      { from: '2026-12-05', templateIds: ['c'] },
      { from: '2026-12-08', templateIds: [] },
    ];
    expect(planFor(plans, '2026-11-30')).toEqual([]);
    expect(planFor(plans, '2026-12-01')).toEqual(['a', 'b']);
    expect(planFor(plans, '2026-12-04')).toEqual(['a', 'b']);
    expect(planFor(plans, '2026-12-05')).toEqual(['c']);
    expect(planFor(plans, '2026-12-20')).toEqual([]);
    expect(planFor(undefined, '2026-12-20')).toEqual([]);
    // order in the list doesn't matter
    expect(planFor([...plans].reverse(), '2026-12-06')).toEqual(['c']);
  });

  it('planFromDay = distinct templates in Day order', () => {
    const t = (id: string, templateId?: string, memberId?: string): TeamDayTask => ({
      id,
      ...(templateId && { templateId }),
      title: id,
      description: '',
      minutes: 1,
      points: 1,
      ...(memberId && { memberId }),
    });
    expect(
      planFromDay([t('1', 'b'), t('2', 'a', 'm1'), t('3', 'b'), t('4'), t('5', 'c'), t('6', 'a')]),
    ).toEqual(['b', 'a', 'c']);
    expect(planFromDay([])).toEqual([]);
  });

  it('normalizeTeam keeps plans sorted and drops bad ones; pruneTeam keeps the one in effect', () => {
    const team: TeamData = {
      members: [],
      templates: [],
      days: {},
      schedule: {},
      plans: [
        { from: '2026-12-05', templateIds: ['c'] },
        { from: '2026-12-01', templateIds: ['a', 'a', 'b'] },
      ],
      daysFilled: ['2026-12-03', '2026-12-01', '2026-12-03'],
    };
    const n = normalizeTeam(team);
    expect(n.plans).toEqual([
      { from: '2026-12-01', templateIds: ['a', 'b'] },
      { from: '2026-12-05', templateIds: ['c'] },
    ]);
    expect(n.daysFilled).toEqual(['2026-12-01', '2026-12-03']);
    const empty = normalizeTeam({ members: [], templates: [], days: {}, schedule: {} });
    expect(empty.plans).toBeUndefined();
    expect(empty.daysFilled).toBeUndefined();
    const keepFrom = '2026-12-03';
    const today = formatDate(addDays(parseDateLocal(keepFrom), TEAM_HISTORY_DAYS));
    const pruned = pruneTeam(n, today);
    expect(pruned.plans).toEqual([
      { from: '2026-12-01', templateIds: ['a', 'b'] },
      { from: '2026-12-05', templateIds: ['c'] },
    ]);
    expect(pruned.daysFilled).toEqual(['2026-12-03']);
    const later = pruneTeam(
      n,
      formatDate(addDays(parseDateLocal('2026-12-06'), TEAM_HISTORY_DAYS)),
    );
    expect(later.plans).toEqual([{ from: '2026-12-05', templateIds: ['c'] }]);
    expect(later.daysFilled).toBeUndefined();
  });
});
