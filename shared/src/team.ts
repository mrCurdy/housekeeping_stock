// The Team stage: members, the task library, day tasks, the schedule, and the score rules (pure).
import { addDays, formatDate, parseDateLocal } from './dates';
import { cleanNames, NAME_LANGS, type LocalizedNames, type NameLang } from './names';
import { type RoomColor, type GuideMark, type RoomNote, SALUTE_TEXT_MAX } from './types';

/** The colour sets a member's fireworks can use; `theme` = the app's theme colours. */
export const SALUTE_COLOR_SETS = ['theme', 'gold', 'rainbow', 'pink', 'ocean', 'forest'] as const;
export type SaluteColors = (typeof SALUTE_COLOR_SETS)[number];

/** Fixed spark colours of each set but `theme` (canvas colours, the same in light and dark). */
export const SALUTE_PALETTES: Readonly<Record<Exclude<SaluteColors, 'theme'>, readonly string[]>> =
  {
    gold: ['#f5c542', '#ffd966', '#e6a817', '#fff2b3', '#c98a0b'],
    rainbow: ['#ef4444', '#f97316', '#eab308', '#22c55e', '#3b82f6', '#8b5cf6'],
    pink: ['#ec4899', '#f472b6', '#f9a8d4', '#db2777', '#fbcfe8'],
    ocean: ['#0ea5e9', '#38bdf8', '#06b6d4', '#2563eb', '#a5f3fc'],
    forest: ['#16a34a', '#22c55e', '#84cc16', '#15803d', '#bef264'],
  };

/** The spark colours of a set; undefined for `theme` / unset (the Salute reads the theme). */
export const salutePalette = (set: SaluteColors | undefined): readonly string[] | undefined =>
  set && set !== 'theme' ? SALUTE_PALETTES[set] : undefined;

/**
 * A member's own 100 % fireworks (set by the admin). Unset parts = the app's salute text and the
 * theme colours; `off` = no fireworks. Never stored empty, with `theme` or with `off: false`.
 */
export interface MemberSalute {
  text?: string;
  colors?: SaluteColors;
  off?: true;
}

/** The salute with only real values (trimmed text ≤ SALUTE_TEXT_MAX), or undefined when empty. */
export function normalizeSalute(s: {
  text?: unknown;
  colors?: unknown;
  off?: unknown;
}): MemberSalute | undefined {
  const out: MemberSalute = {};
  const text = typeof s.text === 'string' ? s.text.trim().slice(0, SALUTE_TEXT_MAX) : '';
  if (text) out.text = text;
  if (
    typeof s.colors === 'string' &&
    s.colors !== 'theme' &&
    (SALUTE_COLOR_SETS as readonly string[]).includes(s.colors)
  )
    out.colors = s.colors as SaluteColors;
  if (s.off === true) out.off = true;
  return Object.keys(out).length > 0 ? out : undefined;
}

/**
 * The app's colour schemes (styles/index.css `[data-palette]`); `aurora` is the default. Not the
 * fireworks sets above (`SALUTE_COLOR_SETS`), which are separate.
 */
export const PALETTES = ['aurora', 'lagoon', 'graphite'] as const;
export type Palette = (typeof PALETTES)[number];
export const THEME_PREFERENCES = ['light', 'dark'] as const;
export type ThemePreference = (typeof THEME_PREFERENCES)[number];

/**
 * A member's own app colours and language (they follow them to any device). Unset colours = the
 * default (`aurora`, `light`), never stored; unset `lang` = the device's language.
 */
export interface MemberLook {
  palette?: Palette;
  theme?: ThemePreference;
  lang?: NameLang;
}

/** The look with only real values, or undefined when it's all defaults. */
export function normalizeLook(l: {
  palette?: unknown;
  theme?: unknown;
  lang?: unknown;
}): MemberLook | undefined {
  const out: MemberLook = {};
  if (
    typeof l.palette === 'string' &&
    l.palette !== 'aurora' &&
    (PALETTES as readonly string[]).includes(l.palette)
  )
    out.palette = l.palette as Palette;
  if (l.theme === 'dark') out.theme = l.theme;
  if (typeof l.lang === 'string' && (NAME_LANGS as readonly string[]).includes(l.lang))
    out.lang = l.lang as NameLang;
  return Object.keys(out).length > 0 ? out : undefined;
}

/** A housekeeper's personal profile (own PIN). Array order = display order. */
export interface TeamMember {
  id: string;
  name: string;
  archived?: true;
  salute?: MemberSalute;
  look?: MemberLook;
  /** #054: the admin's board colour (Plan tab, grey Day cards). Never sent to the member's own app. */
  color?: RoomColor;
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
  /** One per card: its copies are never merged into a "×n" card or stepped. */
  single?: true;
  /** `'cleaning'` = the built-in General cleaning task (one, can't be deleted, always `single`). */
  kind?: TaskKind;
  /** #053: the board cards of this task (library, Day, members) show it. Missing = no colour. */
  color?: RoomColor;
  /** #055: per-language versions of `title` / `description` (like `Localized.names`). */
  titles?: LocalizedNames;
  descriptions?: LocalizedNames;
  /** #068: tracked: the admin sees when it was last done, due every this many days (1–365). */
  everyDays?: number;
  /** A `GuideTopic` id its My day card links to (a removed topic = no button). */
  guideTopicId?: string;
  /** Shown data only (`localizeTeam`): no title version in the UI language. */
  titleMissing?: boolean;
}

/** A built-in task's kind. Missing = an ordinary task. */
export type TaskKind = 'cleaning';

/** A copy of a template planned on one day (editing the library never rewrites it). */
export interface TeamDayTask {
  id: string;
  templateId?: string;
  title: string;
  description: string;
  minutes: number;
  points: number;
  special?: true;
  /** Copied from the template: this copy is always its own card. */
  single?: true;
  /** Copied from the template (`'cleaning'`: Done records a general cleaning of `roomId`). */
  kind?: TaskKind;
  /** A cleaning task's room (set by the admin; may point at a removed room). */
  roomId?: string;
  /** Missing = in the day pool (unassigned). */
  memberId?: string;
  /** ISO time it was marked done. */
  doneAt?: string;
  /** Shown data only (`localizeTeam`): its template has no title version in the UI language. */
  titleMissing?: boolean;
}

export interface TeamData {
  members: TeamMember[];
  templates: TaskTemplate[];
  /** Tasks by `YYYY-MM-DD`, in display order. An empty day isn't stored. */
  days: Record<string, TeamDayTask[]>;
  /** Scheduled hours by member id, then date. Missing = off. */
  schedule: Record<string, Record<string, number>>;
  /** #065: named Day templates, in creation order. Missing = none. */
  dayTemplates?: DayTemplate[];
  /** #065: the template last saved from or chosen for a day, by date. Missing = none. */
  dayTemplateOf?: Record<string, string>;
}

/** A task of a Day template: a day task without id, person, done state or room. */
export type DayTemplateTask = Omit<
  TeamDayTask,
  'id' | 'memberId' | 'doneAt' | 'roomId' | 'titleMissing'
>;

/** #065: a named snapshot of a day's tasks (Day order); choosing it plans them on a day. */
export interface DayTemplate {
  id: string;
  name: string;
  tasks: DayTemplateTask[];
}

export const DAY_TEMPLATE_NAME_MAX = 60;

/** A day task as stored in a Day template (no id, person, done state or room). */
export function toDayTemplateTask(t: TeamDayTask): DayTemplateTask {
  const { id: _id, memberId: _m, doneAt: _d, roomId: _r, titleMissing: _t, ...fields } = t;
  return fields;
}

/** #079: the day's tasks (Day order) still equal the template's: every field and the order. */
export function dayMatchesTemplate(tasks: readonly TeamDayTask[], template: DayTemplate): boolean {
  if (tasks.length !== template.tasks.length) return false;
  return tasks.every((t, i) => {
    const a = toDayTemplateTask(t) as unknown as Record<string, unknown>;
    const b = template.tasks[i] as unknown as Record<string, unknown>;
    const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
    return [...keys].every((k) => JSON.stringify(a[k]) === JSON.stringify(b[k]));
  });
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

/** The fixed id of the built-in General cleaning template. */
export const CLEANING_TEMPLATE_ID = 'tpl-general-cleaning';

/** The built-in General cleaning template as first stored (title '' = shown translated). */
export const cleaningTemplate = (): TaskTemplate => ({
  id: CLEANING_TEMPLATE_ID,
  title: '',
  description: '',
  minutes: 60,
  points: suggestPoints(60, false),
  single: true,
  kind: 'cleaning',
});

/**
 * Exactly one built-in cleaning template: the first one is kept (always `single`), later ones
 * become ordinary; with none (or an ordinary one holding its id), it's added first.
 */
export function withCleaningTemplate(templates: readonly TaskTemplate[]): TaskTemplate[] {
  const builtIn =
    templates.find((t) => t.kind === 'cleaning') ??
    templates.find((t) => t.id === CLEANING_TEMPLATE_ID);
  const out = templates.map((t): TaskTemplate => {
    if (t === builtIn) return { ...t, single: true, kind: 'cleaning' };
    if (t.kind === undefined) return t;
    const { kind: _kind, ...rest } = t;
    return rest;
  });
  return builtIn ? out : [cleaningTemplate(), ...out];
}

/** A cleaning task's room as `/me/day` shows it. */
export interface TaskRoom {
  id: string;
  number: string;
  type?: string;
  /** The room's latest general cleaning before this task's own one. */
  lastCleaned?: { date: string; by: string };
  /** The room's notes, newest first (the last 20). */
  notes: RoomNote[];
}

/** A task in `/me/day`: a cleaning task with an existing room carries it. */
export interface MyDayTask extends TeamDayTask {
  room?: TaskRoom;
  /** The topic its library task links to, with how the member's read mark looks. */
  guide?: { topicId: string; mark: GuideMark };
}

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

/** Points after a card's minutes change from `oldMinutes` to `newMinutes`: proportional, at least 1. */
export function scalePoints(points: number, oldMinutes: number, newMinutes: number): number {
  return Math.max(1, Math.round((points * newMinutes) / oldMinutes));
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

export interface DayScore {
  /** Points of the member's done tasks that day. */
  points: number;
  stars: number;
  /** Scheduled minutes that day (1 pt/min); with no hours, the points of their tasks that day. */
  possible: number;
  /** points ÷ possible, capped at 1; 0 when nothing is possible. */
  ratio: number;
  level: TeamLevel;
}

/** The member's score and level for `date`; everyone starts the day at Bronze. */
export function dayScore(
  team: TeamData,
  memberId: string,
  date: string,
  levels: TeamLevels = DEFAULT_TEAM_LEVELS,
): DayScore {
  const tasks = memberDay(team, date, memberId);
  let points = 0;
  let stars = 0;
  for (const t of tasks) {
    if (!t.doneAt) continue;
    points += t.points;
    if (t.special) stars++;
  }
  const hours = team.schedule[memberId]?.[date] ?? 0;
  const possible = hours > 0 ? Math.round(hours * 60) : tasks.reduce((sum, t) => sum + t.points, 0);
  const ratio = possible > 0 ? Math.min(1, points / possible) : 0;
  return { points, stars, possible, ratio, level: levelFor(ratio, levels) };
}

export interface MonthScore {
  /** Points of the member's done tasks this month (days up to `today`). */
  points: number;
  stars: number;
}

/** The member's points and ⭐ for the month of `today`; they reset on the 1st. */
export function monthScore(team: TeamData, memberId: string, today: string): MonthScore {
  const monthStart = `${today.slice(0, 7)}-01`;
  let points = 0;
  let stars = 0;
  for (const [date, tasks] of Object.entries(team.days)) {
    if (date < monthStart || date > today) continue;
    for (const t of tasks) {
      if (t.memberId !== memberId || !t.doneAt) continue;
      points += t.points;
      if (t.special) stars++;
    }
  }
  return { points, stars };
}

export const validEveryDays = (n: unknown): n is number =>
  typeof n === 'number' && Number.isInteger(n) && n >= 1 && n <= 365;

const validHours = (h: unknown): h is number =>
  typeof h === 'number' && Number.isFinite(h) && h > 0 && h <= 24;

/**
 * Only real values: no empty days, no 0/invalid hours, no `archived` / `special` / `single: false`,
 * `kind`/`roomId` only on cleaning tasks; exactly one built-in cleaning template.
 */
export function normalizeTeam(team: TeamData): TeamData {
  const flag = <
    T extends { special?: unknown; single?: unknown; kind?: unknown; roomId?: unknown },
  >(
    x: T,
  ): T => {
    const { special, single, kind, roomId, ...rest } = x;
    const cleaning = kind === 'cleaning';
    return {
      ...rest,
      ...(special === true && { special: true }),
      ...(single === true && { single: true }),
      ...(cleaning && { kind }),
      ...(cleaning && typeof roomId === 'string' && roomId && { roomId }),
    } as T;
  };
  const days: TeamData['days'] = {};
  for (const [date, tasks] of Object.entries(team.days))
    if (tasks.length > 0) days[date] = tasks.map(flag);
  const schedule: TeamData['schedule'] = {};
  for (const [memberId, byDate] of Object.entries(team.schedule)) {
    const kept = Object.fromEntries(Object.entries(byDate).filter(([, h]) => validHours(h)));
    if (Object.keys(kept).length > 0) schedule[memberId] = kept;
  }
  const dayTemplates = (team.dayTemplates ?? []).map((x) => ({
    ...x,
    tasks: x.tasks.map((t) => toDayTemplateTask(flag(t as TeamDayTask))),
  }));
  const ids = new Set(dayTemplates.map((x) => x.id));
  const dayTemplateOf = Object.fromEntries(
    Object.entries(team.dayTemplateOf ?? {}).filter(([, id]) => ids.has(id)),
  );
  return {
    members: team.members.map(({ archived, salute, look, ...m }) => {
      const s = salute && normalizeSalute(salute);
      const l = look && normalizeLook(look);
      return {
        ...m,
        ...(archived === true && { archived: true }),
        ...(s && { salute: s }),
        ...(l && { look: l }),
      };
    }),
    templates: withCleaningTemplate(
      team.templates.map((x) => {
        const { titles, descriptions, titleMissing: _, everyDays, ...rest } = flag(x);
        const t = cleanNames(titles);
        const d = cleanNames(descriptions);
        return {
          ...rest,
          ...(t && { titles: t }),
          ...(d && { descriptions: d }),
          ...(validEveryDays(everyDays) && { everyDays }),
        };
      }),
    ),
    days,
    schedule,
    ...(dayTemplates.length > 0 && { dayTemplates }),
    ...(Object.keys(dayTemplateOf).length > 0 && { dayTemplateOf }),
  };
}

/**
 * #055: a template's title and description changed in `lang` (only that language's versions; the
 * base stays, so the built-in cleaning keeps its '' base). Without `lang` the base changes. A copy.
 */
export function retitleTemplate<T extends TaskTemplate>(
  tpl: T,
  { title, description }: { title?: string; description?: string },
  lang?: NameLang,
): T {
  const { titles, descriptions, ...rest } = tpl;
  const next = { ...rest } as T;
  let t = titles;
  let d = descriptions;
  if (title !== undefined) {
    if (lang) t = { ...t, [lang]: title };
    else next.title = title;
  }
  if (description !== undefined) {
    if (lang) {
      d = { ...d, [lang]: description };
      // #195: emptied, the base goes too, unless it was written in another language.
      if (!description.trim() && !NAME_LANGS.some((l) => l !== lang && d?.[l] === next.description))
        next.description = '';
    } else next.description = description;
  }
  const ct = cleanNames(t);
  const cd = cleanNames(d);
  return { ...next, ...(ct && { titles: ct }), ...(cd && { descriptions: cd }) };
}

/** #055: a new template's versions: `lang` (the UI language it is created in) gets title and description. */
export const createdTitles = (
  title: string,
  description: string,
  lang?: NameLang,
): Pick<TaskTemplate, 'titles' | 'descriptions'> => {
  const t = lang && cleanNames({ [lang]: title });
  const d = lang && cleanNames({ [lang]: description });
  return { ...(t && { titles: t }), ...(d && { descriptions: d }) };
};

const own = (v: LocalizedNames | undefined, lang: string) => v?.[lang as NameLang]?.trim();

/**
 * #055: a task as shown in `lang`. A template shows its own versions, else its base; a day copy
 * shows its template's versions (so it follows later translations), else its own base copy.
 * `titleMissing` when the template has no title version in `lang` (the unrenamed built-in
 * cleaning, translated by the app, never is). Unchanged tasks are returned as they are.
 */
export function localizeTask<T extends TaskTemplate | TeamDayTask>(
  task: T,
  template: TaskTemplate | undefined,
  lang: string,
): T {
  if (!template) return task;
  const title = own(template.titles, lang) || task.title;
  // #195: a template without a base description was cleared (or never had one): no own copy left.
  const description =
    own(template.descriptions, lang) || (template.description && task.description);
  const builtIn = template.kind === 'cleaning' && !template.title.trim();
  const missing = !own(template.titles, lang) && !builtIn;
  if (title === task.title && description === task.description && missing === !!task.titleMissing)
    return task;
  const { titleMissing: _, ...rest } = task;
  return { ...rest, title, description, ...(missing && { titleMissing: true }) } as T;
}

/** #055: the library and every day task as shown in `lang` (`localizeTask`). */
export function localizeTeam(team: TeamData, lang: string): TeamData {
  const byId = new Map(team.templates.map((x) => [x.id, x]));
  const templates = team.templates.map((x) => localizeTask(x, x, lang));
  const days = Object.fromEntries(
    Object.entries(team.days).map(([date, tasks]) => [
      date,
      tasks.map((x) => localizeTask(x, x.templateId ? byId.get(x.templateId) : undefined, lang)),
    ]),
  );
  return { ...team, templates, days };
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

/**
 * #068: the latest day on or before `today` with a done copy of the template (the latest `doneAt`
 * of that day wins), and who did it. Undefined = never done.
 */
export function lastDone(
  team: TeamData,
  templateId: string,
  today: string,
): { date: string; memberId?: string } | undefined {
  let best: { date: string; doneAt: string; memberId?: string } | undefined;
  for (const [date, tasks] of Object.entries(team.days)) {
    if (date > today) continue;
    for (const t of tasks) {
      if (t.templateId !== templateId || !t.doneAt) continue;
      if (!best || date > best.date || (date === best.date && t.doneAt > best.doneAt))
        best = { date, doneAt: t.doneAt, memberId: t.memberId };
    }
  }
  return best && { date: best.date, ...(best.memberId && { memberId: best.memberId }) };
}

/** #068: days since `lastDate` and the colour: green up to `everyDays`, yellow +1, red later or never. */
export function lastDoneLevel(
  lastDate: string | undefined,
  today: string,
  everyDays: number,
): { days: number | null; color: 'green' | 'yellow' | 'red' } {
  if (!lastDate) return { days: null, color: 'red' };
  const days = Math.round(
    (parseDateLocal(today).getTime() - parseDateLocal(lastDate).getTime()) / 86_400_000,
  );
  return { days, color: days <= everyDays ? 'green' : days === everyDays + 1 ? 'yellow' : 'red' };
}
