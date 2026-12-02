// The Team stage: members, the task library, day tasks, the schedule, and the score rules (pure).
import { addDays, formatDate, parseDateLocal } from './dates';

/** A housekeeper's personal profile (own PIN). Array order = display order. */
export interface TeamMember {
  id: string;
  name: string;
  archived?: true;
}

/** A task in the library. Planning a day copies it into a `TeamDayTask`. */
export interface TaskTemplate {
  id: string;
  title: string;
  description: string;
  minutes: number;
  points: number;
  /** ⭐: a 50 % points bonus is suggested. */
  special?: true;
}

/** A copy of a template planned on one day (editing the library never rewrites it). */
export interface TeamDayTask {
  id: string;
  templateId?: string;
  title: string;
  description: string;
  minutes: number;
  points: number;
  special?: true;
  /** Missing = in the day pool (unassigned). */
  memberId?: string;
  /** ISO time it was marked done. */
  doneAt?: string;
}

export interface TeamData {
  members: TeamMember[];
  templates: TaskTemplate[];
  /** Tasks by `YYYY-MM-DD`, in display order. An empty day isn't stored. */
  days: Record<string, TeamDayTask[]>;
  /** Scheduled hours by member id, then date. Missing = off. */
  schedule: Record<string, Record<string, number>>;
}

export const TEAM_LEVELS = ['bronze', 'silver', 'gold'] as const;
export type TeamLevel = (typeof TEAM_LEVELS)[number];

/** Percent of the possible points a level needs. `settings.teamLevels` (not stored when equal). */
export interface TeamLevels {
  silver: number;
  gold: number;
}
export const DEFAULT_TEAM_LEVELS: Readonly<TeamLevels> = { silver: 60, gold: 85 };

export const isDefaultTeamLevels = (l: TeamLevels): boolean =>
  l.silver === DEFAULT_TEAM_LEVELS.silver && l.gold === DEFAULT_TEAM_LEVELS.gold;

/** The thresholds in use: `settings.teamLevels` when valid (silver < gold), else the defaults. */
export function teamLevels(settings: { teamLevels?: TeamLevels }): TeamLevels {
  const l = settings.teamLevels;
  return l && l.silver >= 1 && l.silver < l.gold && l.gold <= 100
    ? { ...l }
    : { ...DEFAULT_TEAM_LEVELS };
}

/** The next level's name and threshold, or undefined at gold. */
export function nextLevel(
  level: TeamLevel,
  levels: TeamLevels,
): { level: TeamLevel; percent: number } | undefined {
  if (level === 'bronze') return { level: 'silver', percent: levels.silver };
  if (level === 'silver') return { level: 'gold', percent: levels.gold };
  return undefined;
}

/** Days of team history kept (13 months). */
export const TEAM_HISTORY_DAYS = 400;

export const emptyTeam = (): TeamData => ({ members: [], templates: [], days: {}, schedule: {} });

/** 1 point per minute; a special task gets a 50 % bonus (rounded). */
export const suggestPoints = (minutes: number, special: boolean): number =>
  special ? Math.round(minutes * 1.5) : minutes;

export interface DayProgress {
  totalMinutes: number;
  doneMinutes: number;
  /** 0–100 by minutes; 0 when there are no tasks. */
  percent: number;
  /** Points of the done tasks. */
  points: number;
  /** Done special tasks. */
  stars: number;
  /** At least one task and all done. */
  allDone: boolean;
}

export function dayProgress(tasks: readonly TeamDayTask[]): DayProgress {
  let totalMinutes = 0;
  let doneMinutes = 0;
  let points = 0;
  let stars = 0;
  for (const t of tasks) {
    totalMinutes += t.minutes;
    if (!t.doneAt) continue;
    doneMinutes += t.minutes;
    points += t.points;
    if (t.special) stars++;
  }
  return {
    totalMinutes,
    doneMinutes,
    percent: totalMinutes > 0 ? Math.round((doneMinutes / totalMinutes) * 100) : 0,
    points,
    stars,
    allDone: tasks.length > 0 && tasks.every((t) => !!t.doneAt),
  };
}

/** The member's tasks on `date`, in order. */
export const memberDay = (team: TeamData, date: string, memberId: string): TeamDayTask[] =>
  (team.days[date] ?? []).filter((t) => t.memberId === memberId);

/** The day pool: tasks on `date` with no member. */
export const unassigned = (team: TeamData, date: string): TeamDayTask[] =>
  (team.days[date] ?? []).filter((t) => !t.memberId);

/**
 * The day's tasks with `task` (new or moved; its `memberId` is the owner) put before the
 * `index`-th task of its owner's list (the member's, or the pool), the task itself left out;
 * default: last. Same order as the server stores. The input isn't changed.
 */
export function placeDayTask(
  tasks: readonly TeamDayTask[],
  task: TeamDayTask,
  index?: number,
): TeamDayTask[] {
  const day = tasks.filter((t) => t.id !== task.id);
  const owner = day.filter((t) => t.memberId === task.memberId);
  const before = index !== undefined ? owner[index] : undefined;
  const at = before ? day.indexOf(before) : day.length;
  day.splice(at, 0, task);
  return day;
}

export interface MemberLoad {
  /** Planned minutes. */
  minutes: number;
  /** Scheduled hours; 0 = off. */
  hours: number;
  /** More minutes planned than scheduled (shown red, still allowed). */
  over: boolean;
}

export function memberLoad(team: TeamData, date: string, memberId: string): MemberLoad {
  const minutes = memberDay(team, date, memberId).reduce((sum, t) => sum + t.minutes, 0);
  const hours = team.schedule[memberId]?.[date] ?? 0;
  return { minutes, hours, over: minutes > hours * 60 };
}

/** The level a ratio (0–1) reaches; thresholds in percent. */
export function levelFor(ratio: number, levels: TeamLevels = DEFAULT_TEAM_LEVELS): TeamLevel {
  const pct = ratio * 100;
  if (pct >= levels.gold) return 'gold';
  if (pct >= levels.silver) return 'silver';
  return 'bronze';
}

export interface MonthScore {
  /** Points of the member's done tasks this month (days up to `today`). */
  points: number;
  stars: number;
  /** Scheduled minutes this month up to and including `today` (1 pt/min). */
  possible: number;
  /** points ÷ possible, capped at 1; 0 when nothing is possible. */
  ratio: number;
  level: TeamLevel;
}

/** The member's score for the month of `today`; it resets on the 1st. */
export function monthScore(
  team: TeamData,
  memberId: string,
  today: string,
  levels: TeamLevels = DEFAULT_TEAM_LEVELS,
): MonthScore {
  const monthStart = `${today.slice(0, 7)}-01`;
  const inMonth = (d: string) => d >= monthStart && d <= today;
  let points = 0;
  let stars = 0;
  for (const [date, tasks] of Object.entries(team.days)) {
    if (!inMonth(date)) continue;
    for (const t of tasks) {
      if (t.memberId !== memberId || !t.doneAt) continue;
      points += t.points;
      if (t.special) stars++;
    }
  }
  let possible = 0;
  for (const [date, hours] of Object.entries(team.schedule[memberId] ?? {}))
    if (inMonth(date)) possible += Math.round(hours * 60);
  const ratio = possible > 0 ? Math.min(1, points / possible) : 0;
  return { points, stars, possible, ratio, level: levelFor(ratio, levels) };
}

const validHours = (h: unknown): h is number =>
  typeof h === 'number' && Number.isFinite(h) && h > 0 && h <= 24;

/** Only real values: no empty days, no 0/invalid hours, no `archived: false` / `special: false`. */
export function normalizeTeam(team: TeamData): TeamData {
  const flag = <T extends { special?: unknown }>(x: T): T => {
    const { special, ...rest } = x;
    return (special === true ? { ...rest, special: true } : rest) as T;
  };
  const days: TeamData['days'] = {};
  for (const [date, tasks] of Object.entries(team.days))
    if (tasks.length > 0) days[date] = tasks.map(flag);
  const schedule: TeamData['schedule'] = {};
  for (const [memberId, byDate] of Object.entries(team.schedule)) {
    const kept = Object.fromEntries(Object.entries(byDate).filter(([, h]) => validHours(h)));
    if (Object.keys(kept).length > 0) schedule[memberId] = kept;
  }
  return {
    members: team.members.map(({ archived, ...m }) =>
      archived === true ? { ...m, archived: true } : m,
    ),
    templates: team.templates.map(flag),
    days,
    schedule,
  };
}

/** Drops days and schedule entries older than `TEAM_HISTORY_DAYS` before `today`. */
export function pruneTeam(team: TeamData, today: string): TeamData {
  const keepFrom = formatDate(addDays(parseDateLocal(today), -TEAM_HISTORY_DAYS));
  const days = Object.fromEntries(Object.entries(team.days).filter(([d]) => d >= keepFrom));
  const schedule: TeamData['schedule'] = {};
  for (const [memberId, byDate] of Object.entries(team.schedule)) {
    const kept = Object.fromEntries(Object.entries(byDate).filter(([d]) => d >= keepFrom));
    if (Object.keys(kept).length > 0) schedule[memberId] = kept;
  }
  return { ...team, days, schedule };
}
