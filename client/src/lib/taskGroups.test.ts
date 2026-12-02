import type { TeamDayTask } from '@app/shared';
import { describe, expect, it } from 'vitest';
import {
  dayEntries,
  groupDayTasks,
  groupMemberTasks,
  groupStatus,
  planStepper,
  poolCopiesOf,
} from './taskGroups';

const copy = (id: string, over: Partial<TeamDayTask> = {}): TeamDayTask => ({
  id,
  title: 'Room cleaning',
  description: '',
  minutes: 35,
  points: 35,
  templateId: 't1',
  ...over,
});

describe('groupDayTasks', () => {
  it("copies of one template group; a different title or minutes doesn't", () => {
    const groups = groupDayTasks([
      copy('a'),
      copy('x', { title: 'Windows', templateId: 't2' }),
      copy('b'),
      copy('c', { title: 'Room cleaning (big)' }),
      copy('d', { minutes: 40 }),
      copy('e'),
    ]);
    expect(groups.map((g) => g.map((x) => x.id))).toEqual([['a', 'b', 'e'], ['x'], ['c'], ['d']]);
  });

  it('points, the special flag or done keep copies apart', () => {
    const groups = groupDayTasks([
      copy('a'),
      copy('b', { points: 50 }),
      copy('c', { special: true }),
      copy('d', { doneAt: '2026-12-02T10:00:00Z' }),
    ]);
    expect(groups).toHaveLength(4);
  });
});

describe('single (one per card)', () => {
  it('single copies are never grouped', () => {
    const a = copy('a', { single: true });
    const b = copy('b', { single: true });
    const c = copy('c');
    const d = copy('d');
    expect(groupDayTasks([a, b, c, d])).toEqual([[a], [b], [c, d]]);
    expect(groupMemberTasks([a, b, c, d])).toEqual([[a], [b], [c, d]]);
    expect(poolCopiesOf([a, b], a)).toEqual([a]);
  });
});

describe('groupMemberTasks / groupStatus', () => {
  const AT = (h: number) => `2026-12-02T${String(h).padStart(2, '0')}:00:00.000Z`;

  it('done and open copies stay together', () => {
    const groups = groupMemberTasks([
      copy('a', { doneAt: AT(9) }),
      copy('x', { title: 'Windows', templateId: 't2' }),
      copy('b'),
      copy('c', { special: true }),
    ]);
    expect(groups.map((g) => g.map((x) => x.id))).toEqual([['a', 'b'], ['x'], ['c']]);
  });

  it('done count, next open copy and last done copy', () => {
    const status = groupStatus([
      copy('a', { doneAt: AT(10) }),
      copy('b'),
      copy('c', { doneAt: AT(8) }),
      copy('d'),
    ]);
    expect(status.done).toBe(2);
    expect(status.total).toBe(4);
    expect(status.allDone).toBe(false);
    expect(status.nextOpen?.id).toBe('b');
    expect(status.lastDone?.id).toBe('a');
    expect(status.lastOpen?.id).toBe('d');
    const all = groupStatus([copy('a', { doneAt: AT(8) }), copy('b', { doneAt: AT(8) })]);
    expect(all).toMatchObject({ done: 2, allDone: true, nextOpen: undefined, lastOpen: undefined });
    expect(all.lastDone?.id).toBe('b');
    expect(groupStatus([copy('a')])).toMatchObject({ done: 0, lastDone: undefined });
  });
});

describe('planStepper / poolCopiesOf (the member stepper)', () => {
  const DONE = '2026-12-02T08:00:00.000Z';
  const pool = [copy('p1'), copy('p2'), copy('p3')];
  const mine = [copy('m1', { memberId: 'u', doneAt: DONE }), copy('m2', { memberId: 'u' })];

  it('pool copies: unassigned, open, the same job', () => {
    const tasks = [
      copy('p1'),
      copy('x', { title: 'Windows', templateId: 't2' }),
      copy('d', { doneAt: DONE }),
      copy('o', { memberId: 'other' }),
      copy('p2'),
    ];
    expect(poolCopiesOf(tasks, mine[1]!).map((x) => x.id)).toEqual(['p1', 'p2']);
  });

  it('+ takes from the pool first, creates when the pool is empty', () => {
    expect(planStepper(pool, mine, 3)).toEqual({ toMember: ['p3'], toPool: [], create: 0 });
    expect(planStepper(pool, mine, 6)).toEqual({
      toMember: ['p1', 'p2', 'p3'],
      toPool: [],
      create: 1,
    });
    expect(planStepper([], mine, 3)).toEqual({ toMember: [], toPool: [], create: 1 });
  });

  it('− returns the last open copy', () => {
    const three = [...mine, copy('m3', { memberId: 'u' })];
    expect(planStepper(pool, three, 2)).toEqual({ toMember: [], toPool: ['m3'], create: 0 });
    expect(planStepper(pool, three, 1)).toEqual({ toMember: [], toPool: ['m3', 'm2'], create: 0 });
  });

  it('target below done count is clamped (and above 50)', () => {
    const three = [...mine, copy('m3', { memberId: 'u', doneAt: DONE })];
    expect(planStepper(pool, three, 0)).toEqual({ toMember: [], toPool: ['m2'], create: 0 });
    expect(planStepper([], mine, 99).create).toBe(48);
  });

  it('member target is clamped to at least 1', () => {
    const empty = { toMember: [], toPool: [], create: 0 };
    expect(planStepper(pool, [copy('m', { memberId: 'u' })], 0)).toEqual(empty);
    const two = [copy('m2', { memberId: 'u' }), copy('m3', { memberId: 'u' })];
    expect(planStepper(pool, two, 0).toPool).toEqual(['m3']);
  });
});

describe('dayEntries', () => {
  const t = (id: string, templateId: string, memberId?: string): TeamDayTask => ({
    id,
    templateId,
    title: templateId,
    description: '',
    minutes: 10,
    points: 10,
    ...(memberId && { memberId }),
  });

  it('pool groups then grey member entries per job; plan order keeps an assigned job in place', () => {
    // Minibar's only copy was assigned, so it moved to the end of the day
    const tasks = [
      t('a1', 'room'),
      t('a2', 'room'),
      t('g1', 'general'),
      t('a3', 'room', 'm2'),
      t('b1', 'minibar', 'm2'),
    ];
    const entries = dayEntries(tasks, ['room', 'minibar', 'general']);
    expect(entries.map((e) => [e.copies.map((x) => x.id).join(','), e.memberId])).toEqual([
      ['a1,a2', undefined],
      ['a3', 'm2'],
      ['b1', 'm2'],
      ['g1', undefined],
    ]);
    expect(dayEntries(tasks).map((e) => e.copies[0]!.id)).toEqual(['a1', 'a3', 'g1', 'b1']);
  });
});
