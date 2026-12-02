import type { TeamDayTask } from '@app/shared';
import { groupMemberTasks } from '@/lib/taskGroups';

/** The latest `doneAt` of a group. */
const doneTime = (copies: readonly TeamDayTask[]) =>
  copies.reduce((max, x) => (x.doneAt! > max ? x.doneAt! : max), '');

/**
 * My day's display order: identical copies as one group (`groupMemberTasks`), groups with an open
 * copy first in the planned order, then fully done ones by their last `doneAt` (newest last).
 * Display only: the planned order on the server never changes.
 */
export function myDayGroups(tasks: readonly TeamDayTask[]): TeamDayTask[][] {
  const groups = groupMemberTasks(tasks);
  const open = groups.filter((g) => g.some((x) => !x.doneAt));
  const done = groups
    .filter((g) => g.every((x) => x.doneAt))
    .map((g) => [doneTime(g), g] as const)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([, g]) => g);
  return [...open, ...done];
}
