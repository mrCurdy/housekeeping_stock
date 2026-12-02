import type { TeamDayTask } from '@app/shared';

/**
 * My day's display order: open tasks first in the planned order, then done ones by `doneAt`
 * (newest last). Display only: the planned order on the server never changes.
 */
export function myDayOrder(tasks: readonly TeamDayTask[]): TeamDayTask[] {
  const open = tasks.filter((task) => !task.doneAt);
  const done = tasks
    .filter((task) => task.doneAt)
    .sort((a, b) => (a.doneAt! < b.doneAt! ? -1 : a.doneAt! > b.doneAt! ? 1 : 0));
  return [...open, ...done];
}
