import type { TeamDayTask } from '@app/shared';
import { describe, expect, it } from 'vitest';
import { myDayGroups } from './order';

const task = (id: string, doneAt?: string) =>
  ({
    id,
    title: id,
    description: '',
    minutes: 10,
    points: 10,
    memberId: 'm1',
    ...(doneAt && { doneAt }),
  }) as TeamDayTask;

describe('myDayGroups', () => {
  it('open tasks first in plan order, done tasks after by doneAt', () => {
    const tasks = [
      task('a', '2026-12-02T10:00:00.000Z'),
      task('b'),
      task('c', '2026-12-02T08:00:00.000Z'),
      task('d'),
    ];
    expect(myDayGroups(tasks).map((g) => g.map((t) => t.id).join())).toEqual(['b', 'd', 'c', 'a']);
    expect(tasks.map((t) => t.id)).toEqual(['a', 'b', 'c', 'd']);
  });

  it('copies group; a group is done only when every copy is', () => {
    const copy = (id: string, doneAt?: string) => ({ ...task(id, doneAt), title: 'Beds' });
    const tasks = [copy('a', '2026-12-02T09:00:00.000Z'), task('b'), copy('c')];
    expect(myDayGroups(tasks).map((g) => g.map((t) => t.id).join())).toEqual(['a,c', 'b']);
    const done = [
      copy('a', '2026-12-02T09:00:00.000Z'),
      task('b'),
      copy('c', '2026-12-02T10:00:00.000Z'),
    ];
    expect(myDayGroups(done).map((g) => g.map((t) => t.id).join())).toEqual(['b', 'a,c']);
  });
});
