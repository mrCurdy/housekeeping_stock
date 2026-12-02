import type { TeamDayTask } from '@app/shared';

/** What makes two day tasks the same job: template, title, minutes, points, special (and done). */
const keyOf = (t: TeamDayTask, byDone: boolean) =>
  JSON.stringify([
    t.templateId ?? '',
    t.title,
    t.minutes,
    t.points,
    !!t.special,
    byDone && !!t.doneAt,
  ]);

function groupBy(tasks: readonly TeamDayTask[], byDone: boolean): TeamDayTask[][] {
  const groups = new Map<string, TeamDayTask[]>();
  for (const task of tasks) {
    const key = keyOf(task, byDone);
    const group = groups.get(key);
    if (group) group.push(task);
    else groups.set(key, [task]);
  }
  return [...groups.values()];
}

/**
 * The Day column's display groups: identical copies (same template, title, minutes, points,
 * special flag and done state) as one list, in the order of each group's first copy. Display only:
 * the stored data stays one row per copy.
 */
export const groupDayTasks = (tasks: readonly TeamDayTask[]) => groupBy(tasks, true);

/**
 * One member's display groups (My day, the board's member panel): like `groupDayTasks`, but done
 * and open copies stay together, so a group reads "1/12 done".
 */
export const groupMemberTasks = (tasks: readonly TeamDayTask[]) => groupBy(tasks, false);

export interface GroupStatus {
  done: number;
  total: number;
  allDone: boolean;
  /** The first open copy in plan order: what Done ticks. */
  nextOpen?: TeamDayTask;
  /** The last open copy in plan order: what a one-copy move or remove takes. */
  lastOpen?: TeamDayTask;
  /** The latest ticked copy (by `doneAt`, then plan order): what Undo unticks. */
  lastDone?: TeamDayTask;
}

/** Done count and the copies a group's Done / Undo / move act on. */
export function groupStatus(copies: readonly TeamDayTask[]): GroupStatus {
  const open = copies.filter((x) => !x.doneAt);
  const done = copies.filter((x) => x.doneAt);
  const lastDone = done.reduce<TeamDayTask | undefined>(
    (best, x) => (!best || x.doneAt! >= best.doneAt! ? x : best),
    undefined,
  );
  return {
    done: done.length,
    total: copies.length,
    allDone: open.length === 0,
    nextOpen: open[0],
    lastOpen: open[open.length - 1],
    lastDone,
  };
}
