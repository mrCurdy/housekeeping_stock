import type { TeamDayTask } from '@app/shared';
import { describe, expect, it } from 'vitest';
import { groupDayTasks } from './groupDayTasks';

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
