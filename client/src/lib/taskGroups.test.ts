import type { TeamDayTask } from '@app/shared';
import { describe, expect, it } from 'vitest';
import { groupDayTasks, groupMemberTasks, groupStatus } from './taskGroups';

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
