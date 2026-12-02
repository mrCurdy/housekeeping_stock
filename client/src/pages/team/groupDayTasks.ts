import type { TeamDayTask } from '@app/shared';

/** What makes two day tasks the same job on the Day column (done copies stay apart). */
const keyOf = (t: TeamDayTask) =>
  JSON.stringify([t.templateId ?? '', t.title, t.minutes, t.points, !!t.special, !!t.doneAt]);

/**
 * The Day column's display groups: identical copies (same template, title, minutes, points,
 * special flag and done state) as one list, in the order of each group's first copy. Display only:
 * the stored data stays one row per copy.
 */
export function groupDayTasks(tasks: readonly TeamDayTask[]): TeamDayTask[][] {
  const groups = new Map<string, TeamDayTask[]>();
  for (const task of tasks) {
    const key = keyOf(task);
    const group = groups.get(key);
    if (group) group.push(task);
    else groups.set(key, [task]);
  }
  return [...groups.values()];
}
