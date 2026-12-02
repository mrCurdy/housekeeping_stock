import type { TeamDayTask } from '@app/shared';

/**
 * What makes two day tasks the same job: template, title, minutes, points, special (and done).
 * A `single` (one per card) copy is only ever its own job.
 */
const keyOf = (t: TeamDayTask, byDone: boolean) =>
  t.single
    ? `single:${t.id}`
    : JSON.stringify([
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
 * special flag and done state) as one list, in the order of each group's first copy; a `single`
 * copy is always a group of its own. Display only: the stored data stays one row per copy.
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

/** The most copies one member's stepper can hold (as on the Day column). */
export const STEPPER_MAX = 50;

/** The Day pool's open copies of `task`'s job (same key as the groups, unassigned, not done). */
export const poolCopiesOf = (tasks: readonly TeamDayTask[], task: TeamDayTask) =>
  tasks.filter((x) => !x.memberId && !x.doneAt && keyOf(x, false) === keyOf(task, false));

export interface StepperPlan {
  /** Pool copies to assign to the member (the pool's last ones). */
  toMember: string[];
  /** The member's open copies to send back to the pool (last open first). */
  toPool: string[];
  /** New copies to create for the member once the pool is empty. */
  create: number;
}

/**
 * What a member card's − [n] + stepper does to reach `target` copies: more takes the pool's copies
 * first (the last ones) and creates the rest, fewer sends the last open copies back to the pool.
 * Done copies never move and the last copy stays: the target is clamped to
 * [max(1, done), STEPPER_MAX] (removing the task is the card menu's job).
 */
export function planStepper(
  pool: readonly TeamDayTask[],
  group: readonly TeamDayTask[],
  target: number,
): StepperPlan {
  const done = group.filter((x) => x.doneAt).length;
  const n = Math.min(STEPPER_MAX, Math.max(1, done, target));
  const plan: StepperPlan = { toMember: [], toPool: [], create: 0 };
  if (n > group.length) {
    const more = n - group.length;
    const take = Math.min(more, pool.length);
    plan.toMember = pool.slice(pool.length - take).map((x) => x.id);
    plan.create = more - take;
  } else if (n < group.length) {
    const open = group.filter((x) => !x.doneAt);
    plan.toPool = open
      .slice(open.length - (group.length - n))
      .reverse()
      .map((x) => x.id);
  }
  return plan;
}

/** One Day column card: open pool copies (no `memberId`), or a member's copies of one job (grey). */
export interface DayEntry {
  copies: TeamDayTask[];
  memberId?: string;
}

/**
 * The Day column's list: per job (same key as the groups), its pool groups (`groupDayTasks`), then
 * one grey entry per member holding copies, so a fully assigned task keeps its place. Jobs come in
 * Day order (first copy, assigned or not); those whose template is in `plan` take the plan's order
 * among the places they hold, so assigning a job's last copy doesn't move it to the end.
 */
export function dayEntries(tasks: readonly TeamDayTask[], plan: readonly string[] = []) {
  const jobs = new Map<string, { pool: TeamDayTask[]; members: Map<string, TeamDayTask[]> }>();
  for (const task of tasks) {
    const key = keyOf(task, false);
    let job = jobs.get(key);
    if (!job) jobs.set(key, (job = { pool: [], members: new Map() }));
    if (!task.memberId) job.pool.push(task);
    else {
      const list = job.members.get(task.memberId);
      if (list) list.push(task);
      else job.members.set(task.memberId, [task]);
    }
  }
  const order = [...jobs.values()];
  const rank = (job: (typeof order)[number]) => {
    const first = job.pool[0] ?? [...job.members.values()][0]![0]!;
    return first.templateId ? plan.indexOf(first.templateId) : -1;
  };
  const slots = order.flatMap((job, i) => (rank(job) >= 0 ? [i] : []));
  const planned = slots.map((i) => order[i]!).sort((a, b) => rank(a) - rank(b));
  slots.forEach((slot, i) => (order[slot] = planned[i]!));
  return order.flatMap((job): DayEntry[] => [
    ...groupDayTasks(job.pool).map((copies) => ({ copies })),
    ...[...job.members].map(([memberId, copies]) => ({ copies, memberId })),
  ]);
}
