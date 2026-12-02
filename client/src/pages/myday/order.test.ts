import type { TeamDayTask } from '@app/shared';
import { describe, expect, it } from 'vitest';
import { myDayOrder } from './order';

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

describe('myDayOrder', () => {
  it('open tasks first in plan order, done tasks after by doneAt', () => {
    const tasks = [
      task('a', '2026-12-02T10:00:00.000Z'),
      task('b'),
      task('c', '2026-12-02T08:00:00.000Z'),
      task('d'),
    ];
    expect(myDayOrder(tasks).map((t) => t.id)).toEqual(['b', 'd', 'c', 'a']);
    expect(tasks.map((t) => t.id)).toEqual(['a', 'b', 'c', 'd']);
  });
});
