import { randomUUID } from 'node:crypto';
import type Database from 'better-sqlite3';
import {
  type AppSettings,
  ROOM_COLORS,
  type RoomColor,
  createdName,
  cleanRecord,
  type DayChecks,
  emptyStockData,
  type Group,
  type Item,
  type Location,
  type LocalizedNames,
  type NameLang,
  normalizeGuides,
  renameIn,
  type Guide,
  type GuideData,
  type GuidePhoto,
  type GuideTopic,
  type Room,
  type RoomNote,
  type RoomStatus,
  roomStatusList,
  type StockCard,
  type Task,
  type RoomType,
  type RoomUnit,
  type RoomUnitGroup,
  type TaskGroup,
  taskGroupList,
  type TaskTemplate,
  type DayTemplate,
  type DayTemplateTask,
  type TeamData,
  type TeamDayTask,
  normalizeLook,
  normalizeSalute,
  type TeamMember,
  withCleaningTemplate,
} from '@app/shared';
import type { NamedRepo, SnapshotData, SnapshotOptions } from '../types';

/** How long an uploaded guide image may wait for the save that puts it into an album. */
const UPLOAD_GRACE_MS = 60 * 60 * 1000;

/* Row shapes as stored (snake_case, missing values as NULL) */
export interface NamedRow {
  id: string;
  name: string;
}
/** A row of a table with per-language names (`LOCALIZED_TABLES`): `names` is JSON or NULL. */
export interface LocalizedRow extends NamedRow {
  names: string | null;
}
/** Tables whose names have per-language versions (migration 7). */
export const LOCALIZED_TABLES = new Set<string>([
  'items',
  'room_types',
  'room_units',
  'room_unit_groups',
  'room_statuses',
]);
export const toLocalized = <R extends LocalizedRow>({ names, ...rest }: R) => ({
  ...rest,
  ...(names && { names: JSON.parse(names) as LocalizedNames }),
});
export const namesJson = (names: LocalizedNames | undefined) =>
  names && Object.keys(names).length ? JSON.stringify(names) : null;

export interface MultiplierRow {
  item_id: string;
  group_id: string;
  qty: number;
}
export interface RecordRow {
  item_id: string;
  date: string;
  c: number | null;
  i: number | null;
  m: number | null;
  mc: number | null;
}
export interface DepartureRow {
  group_id: string;
  date: string;
  d: number;
}
export interface CountRow {
  date: string;
  location_id: string;
  item_id: string;
  value: number;
}
export interface TaskRow {
  id: string;
  name: string;
  description: string;
  added: string | null;
  removed: string | null;
  earlier_json: string | null;
  group_id: string | null;
}

export interface RoomRow {
  id: string;
  number: string;
  type_id: string | null;
  note: string | null;
}
export interface UnitStatusRow {
  room_id: string;
  unit_id: string;
  status_id: string;
  by: string;
  at: string;
  note: string | null;
}
export interface CleaningRow {
  room_id: string;
  date: string;
  by: string;
}
export const toRoom = (r: RoomRow): Room => ({
  id: r.id,
  number: r.number,
  ...(r.type_id && { type: r.type_id }),
  ...(r.note && { note: r.note }),
});
/** A room's cleanings come back newest first: by date, then the one recorded later. */
export const CLEANING_ORDER = 'ORDER BY date DESC, rowid DESC';
export interface RoomNoteRow {
  id: string;
  room_id: string;
  date: string;
  by: string;
  text: string;
}
/** A room's notes, newest first, as its cleanings. */
export const ROOM_NOTE_ORDER = CLEANING_ORDER;

export const toTask = (r: TaskRow): Task => ({
  id: r.id,
  name: r.name,
  description: r.description,
  ...(r.added && { added: r.added }),
  ...(r.removed && { removed: r.removed }),
  ...(r.earlier_json && { earlier: JSON.parse(r.earlier_json) as Task['earlier'] }),
  ...(r.group_id && { group: r.group_id }),
});
export const taskParams = (t: Task) => ({
  id: t.id,
  name: t.name,
  description: t.description,
  added: t.added ?? null,
  removed: t.removed ?? null,
  earlier_json: t.earlier?.length ? JSON.stringify(t.earlier) : null,
  group_id: t.group ?? null,
});

export interface TeamMemberRow {
  id: string;
  name: string;
  archived: number;
  /** `MemberSalute` as JSON; NULL = the defaults. */
  salute: string | null;
  look: string | null;
  color: string | null;
  pos: number;
}
export interface TeamTemplateRow {
  id: string;
  title: string;
  description: string;
  minutes: number;
  points: number;
  special: number;
  single: number;
  kind: string | null;
  color: string | null;
  titles: string | null;
  descriptions: string | null;
  every_days: number | null;
  guide_topic_id: string | null;
  pos: number;
}
export interface TeamDayTaskRow extends Omit<
  TeamTemplateRow,
  'pos' | 'color' | 'titles' | 'descriptions' | 'every_days'
> {
  date: string;
  room_id: string | null;
  template_id: string | null;
  member_id: string | null;
  done_at: string | null;
  pos: number;
}
/** The stored salute JSON, normalized (bad JSON reads as none). */
const readSalute = (json: string | null) => {
  if (!json) return undefined;
  try {
    return normalizeSalute(JSON.parse(json) as Record<string, unknown>);
  } catch {
    return undefined;
  }
};
/** A salute as stored: NULL when it has no real values. */
export const saluteJson = (s: Parameters<typeof normalizeSalute>[0] | undefined): string | null => {
  const n = s && normalizeSalute(s);
  return n ? JSON.stringify(n) : null;
};
/** The stored look JSON, normalized (bad JSON reads as none). */
const readLook = (json: string | null) => {
  if (!json) return undefined;
  try {
    return normalizeLook(JSON.parse(json) as Record<string, unknown>);
  } catch {
    return undefined;
  }
};
/** A look as stored: NULL when it's all defaults. */
export const lookJson = (l: Parameters<typeof normalizeLook>[0] | undefined): string | null => {
  const n = l && normalizeLook(l);
  return n ? JSON.stringify(n) : null;
};
const isRoomColor = (c: string | null): c is RoomColor =>
  !!c && (ROOM_COLORS as readonly string[]).includes(c);
export const toTeamMember = (r: TeamMemberRow): TeamMember => {
  const salute = readSalute(r.salute);
  const look = readLook(r.look);
  return {
    id: r.id,
    name: r.name,
    ...(r.archived ? { archived: true as const } : {}),
    ...(salute && { salute }),
    ...(look && { look }),
    ...(isRoomColor(r.color) && { color: r.color }),
  };
};
export const toTemplate = (r: TeamTemplateRow): TaskTemplate => ({
  id: r.id,
  title: r.title,
  description: r.description,
  minutes: r.minutes,
  points: r.points,
  ...(r.special ? { special: true as const } : {}),
  ...(r.single ? { single: true as const } : {}),
  ...(r.kind === 'cleaning' && { kind: 'cleaning' as const }),
  ...(isRoomColor(r.color) && { color: r.color }),
  ...(r.titles && { titles: JSON.parse(r.titles) as LocalizedNames }),
  ...(r.descriptions && { descriptions: JSON.parse(r.descriptions) as LocalizedNames }),
  ...(r.every_days && { everyDays: r.every_days }),
  ...(r.guide_topic_id && { guideTopicId: r.guide_topic_id }),
});
export const toDayTask = (r: TeamDayTaskRow): TeamDayTask => ({
  id: r.id,
  ...(r.template_id && { templateId: r.template_id }),
  title: r.title,
  description: r.description,
  minutes: r.minutes,
  points: r.points,
  ...(r.special ? { special: true as const } : {}),
  ...(r.single ? { single: true as const } : {}),
  ...(r.kind === 'cleaning' && { kind: 'cleaning' as const }),
  ...(r.kind === 'cleaning' && r.room_id && { roomId: r.room_id }),
  ...(r.member_id && { memberId: r.member_id }),
  ...(r.done_at && { doneAt: r.done_at }),
});
/** The day tasks of one date, in display order (`pos` is numbered per day). */
export const DAY_TASK_ORDER = 'ORDER BY date, pos';

/** The team's tables: `fill()` leaves them alone when the data has no `team` (an old backup). */
export const TEAM_TABLES = [
  'team_members',
  'team_templates',
  'team_day_tasks',
  'team_schedule',
  'team_day_templates',
  'team_day_template_of',
] as const;

export interface TeamDayTemplateRow {
  id: string;
  name: string;
  pos: number;
  tasks: string;
}
export const toDayTemplate = (r: TeamDayTemplateRow): DayTemplate => ({
  id: r.id,
  name: r.name,
  tasks: JSON.parse(r.tasks) as DayTemplateTask[],
});

/**
 * Drops the PINs, sessions and guide reads of members that no longer exist, and the sessions of
 * archived ones.
 */
export const deleteOrphanMemberAuth = (run: Ctx['run']) => {
  run(
    'DELETE FROM sessions WHERE member_id IS NOT NULL AND member_id NOT IN (SELECT id FROM team_members)',
  );
  run('DELETE FROM sessions WHERE member_id IN (SELECT id FROM team_members WHERE archived = 1)');
  run('DELETE FROM member_pins WHERE member_id NOT IN (SELECT id FROM team_members)');
  run('DELETE FROM guide_reads WHERE member_id NOT IN (SELECT id FROM team_members)');
};

export interface GuideRow {
  id: string;
  title: string;
  titles: string | null;
  pos: number;
}
export interface GuideTopicRow {
  id: string;
  guide_id: string;
  title: string;
  titles: string | null;
  text: string;
  texts: string | null;
  photos: string;
  checklist: string | null;
  revised_at: string;
  pos: number;
}
export const toGuide = (r: GuideRow): Guide => ({
  id: r.id,
  title: r.title,
  ...(r.titles && { titles: JSON.parse(r.titles) as LocalizedNames }),
  pos: r.pos,
});
export const toTopic = (r: GuideTopicRow): GuideTopic => ({
  id: r.id,
  guideId: r.guide_id,
  title: r.title,
  ...(r.titles && { titles: JSON.parse(r.titles) as LocalizedNames }),
  text: r.text ?? '',
  ...(r.texts && { texts: JSON.parse(r.texts) as LocalizedNames }),
  photos: r.photos ? (JSON.parse(r.photos) as GuidePhoto[]) : [],
  ...(r.checklist && { checklist: JSON.parse(r.checklist) as GuideTopic['checklist'] }),
  revisedAt: r.revised_at,
  pos: r.pos,
});

/** The guides' tables: `fill()` leaves them alone when the data has no `guides` (an old backup). */
export const GUIDE_TABLES = ['guides', 'guide_topics'] as const;
/** Tables holding text of the guides in the dataset (never image bytes or read marks). */
export const DATA_TABLES = [
  'items',
  'multipliers',
  'records',
  'groups',
  'departures',
  'locations',
  'counts',
  'tasks',
  'task_groups',
  'checks',
  'notes',
  'stock_cards',
  'settings',
  'rooms',
  'room_types',
  'room_units',
  'room_unit_groups',
  'room_statuses',
  'unit_status',
  'cleanings',
  'room_notes',
  ...TEAM_TABLES,
  ...GUIDE_TABLES,
] as const;
export type NamedTable =
  | 'items'
  | 'groups'
  | 'locations'
  | 'task_groups'
  | 'room_types'
  | 'room_units'
  | 'room_unit_groups';

/** Settings stored as numbers (the key/value table holds text). */
const NUMBER_SETTINGS = new Set<keyof AppSettings>(['cleanGreenDays', 'cleanYellowDays']);
/** Settings stored as JSON text. */
const JSON_SETTINGS = new Set<keyof AppSettings>(['rolePermissions', 'teamLevels']);

const settingValue = (key: keyof AppSettings, value: string): unknown => {
  if (NUMBER_SETTINGS.has(key)) return Number(value);
  if (JSON_SETTINGS.has(key)) return JSON.parse(value) as unknown;
  return value;
};

/**
 * What every repo file gets from `index.ts`: the query helpers on the open connection, and
 * `write(fn)` (the daily backup, then `fn` and pruning in one transaction).
 */
export interface Ctx {
  all: <T>(query: string, ...params: unknown[]) => T[];
  get: <T>(query: string, ...params: unknown[]) => T | undefined;
  run: (query: string, ...params: unknown[]) => Database.RunResult;
  prepare: (query: string) => Database.Statement;
  /** Runs `fn` in a transaction outside `write()` (no backup, no prune). */
  transaction: <T>(fn: () => T) => T;
  write: <T>(fn: () => T) => T;
  /** Today's local date (`YYYY-MM-DD`; tests move the clock). */
  today: () => string;
}

/** Shared row helpers: reading and writing the tables several repos (and the backups) touch. */
export function createRows({ all, get, run, prepare }: Omit<Ctx, 'write' | 'today'>) {
  const nextPos = (table: NamedTable | 'tasks' | 'room_statuses') =>
    get<{ n: number }>(`SELECT COALESCE(MAX(pos) + 1, 0) AS n FROM ${table}`)!.n;

  const readStockCards = () =>
    all<{ id: StockCard }>('SELECT id FROM stock_cards ORDER BY pos').map((r) => r.id);
  const writeStockCards = (order: StockCard[]) => {
    run('DELETE FROM stock_cards');
    const stmt = prepare('INSERT INTO stock_cards (id, pos) VALUES (?, ?)');
    order.forEach((id, pos) => stmt.run(id, pos));
  };

  /** Settings are key/value rows (numbers as text, objects as JSON); a missing row is the default. */
  const readSettings = (): AppSettings =>
    Object.fromEntries(
      all<{ key: keyof AppSettings; value: string }>('SELECT key, value FROM settings').map((r) => [
        r.key,
        settingValue(r.key, r.value),
      ]),
    );
  /** undefined or '' deletes the row (= the default); 0 is stored. */
  const writeSetting = (key: keyof AppSettings, value: string | number | object | undefined) => {
    if (value !== undefined && value !== '') {
      run(
        'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value',
        key,
        typeof value === 'object' ? JSON.stringify(value) : String(value),
      );
    } else run('DELETE FROM settings WHERE key = ?', key);
  };

  /** A { id, name } list in display order (with `names` where the table has them). */
  const readNamed = (table: NamedTable) =>
    LOCALIZED_TABLES.has(table)
      ? all<LocalizedRow>(`SELECT id, name, names FROM ${table} ORDER BY pos`).map(toLocalized)
      : all<NamedRow>(`SELECT id, name FROM ${table} ORDER BY pos`);
  /** Puts the listed ids first, in that order (unknown ids are ignored); returns the list. */
  const reorderRows = <T extends { id: string }>(table: string, rows: T[], ids: string[]) => {
    const rank = new Map(ids.map((id, n) => [id, n]));
    const at = (id: string) => rank.get(id) ?? Infinity;
    const sorted = [...rows].sort((a, b) => at(a.id) - at(b.id));
    const stmt = prepare(`UPDATE ${table} SET pos = ? WHERE id = ?`);
    sorted.forEach((r, pos) => stmt.run(pos, r.id));
    return sorted;
  };

  /** The units in order, each with its group (`group_id`, set for every unit since migration 8). */
  const readUnits = (): RoomUnit[] =>
    all<LocalizedRow & { group_id: string | null }>(
      'SELECT id, name, names, group_id FROM room_units ORDER BY pos',
    ).map(({ group_id, ...row }) => ({
      ...toLocalized(row),
      ...(group_id && { group: group_id }),
    }));

  const readRoom = (id: string) => {
    const row = get<RoomRow>('SELECT * FROM rooms WHERE id = ?', id);
    return row && toRoom(row);
  };
  const hasRow = (table: 'rooms' | 'room_types' | 'room_units' | 'room_unit_groups', id: string) =>
    !!get(`SELECT 1 FROM ${table} WHERE id = ?`, id);
  /** The statuses in order; the defaults while none is stored. Never empty. */
  const readRoomStatuses = () =>
    roomStatusList({
      roomStatuses: all<LocalizedRow & { color: RoomStatus['color'] }>(
        'SELECT id, name, color, names FROM room_statuses ORDER BY pos',
      ).map(toLocalized),
    });
  const writeRoomStatuses = (list: RoomStatus[]) => {
    run('DELETE FROM room_statuses');
    const stmt = prepare(
      'INSERT INTO room_statuses (id, name, color, names, pos) VALUES (?, ?, ?, ?, ?)',
    );
    list.forEach((s, pos) => stmt.run(s.id, s.name, s.color, namesJson(s.names), pos));
  };
  const readCleanings = (roomId: string) =>
    all<CleaningRow>(
      `SELECT date, by FROM cleanings WHERE room_id = ? ${CLEANING_ORDER}`,
      roomId,
    ).map(({ date, by }) => ({ date, by }));

  const readRoomNotes = (roomId: string): RoomNote[] =>
    all<RoomNoteRow>(
      `SELECT id, date, by, text FROM room_notes WHERE room_id = ? ${ROOM_NOTE_ORDER}`,
      roomId,
    ).map(({ id, date, by, text }) => ({ id, date, by, text }));

  const readTasks = () => all<TaskRow>('SELECT * FROM tasks ORDER BY pos').map(toTask);
  const readTask = (id: string) => {
    const row = get<TaskRow>('SELECT * FROM tasks WHERE id = ?', id);
    return row && toTask(row);
  };
  const insertTask = (t: Task, pos: number) =>
    run(
      `INSERT INTO tasks (id, name, description, added, removed, earlier_json, group_id, pos)
       VALUES (@id, @name, @description, @added, @removed, @earlier_json, @group_id, @pos)`,
      { ...taskParams(t), pos },
    );
  const updateTask = (t: Task) =>
    run(
      `UPDATE tasks SET name = @name, description = @description, added = @added,
       removed = @removed, earlier_json = @earlier_json, group_id = @group_id WHERE id = @id`,
      taskParams(t),
    );
  /** Never empty: an empty table reads as the default group. */
  const readTaskGroups = () =>
    taskGroupList(all<NamedRow>('SELECT id, name FROM task_groups ORDER BY pos'));
  const writeTaskGroups = (groups: TaskGroup[]) => {
    run('DELETE FROM task_groups');
    const stmt = prepare('INSERT INTO task_groups (id, name, pos) VALUES (?, ?, ?)');
    taskGroupList(groups).forEach((g, pos) => stmt.run(g.id, g.name, pos));
  };
  const dayChecks = (date: string): DayChecks =>
    Object.fromEntries(
      all<{ task_id: string; at: string }>(
        'SELECT task_id, at FROM checks WHERE date = ?',
        date,
      ).map((r) => [r.task_id, r.at]),
    );

  const hasItem = (id: string) => !!get('SELECT 1 FROM items WHERE id = ?', id);
  const readItem = (id: string): Item | null => {
    const raw = get<LocalizedRow>('SELECT id, name, names FROM items WHERE id = ?', id);
    if (!raw) return null;
    const row = toLocalized(raw);
    const multipliers = Object.fromEntries(
      all<MultiplierRow>('SELECT * FROM multipliers WHERE item_id = ? ORDER BY rowid', id).map(
        (m) => [m.group_id, m.qty],
      ),
    );
    return { ...row, multipliers };
  };

  /** The team; with `teamFrom`, only day tasks on or after that date (members, library, schedule in full). */
  const readTeam = (teamFrom?: string): TeamData => {
    const team: TeamData = {
      members: all<TeamMemberRow>('SELECT * FROM team_members ORDER BY pos').map(toTeamMember),
      templates: all<TeamTemplateRow>('SELECT * FROM team_templates ORDER BY pos').map(toTemplate),
      days: {},
      schedule: {},
    };
    const days = teamFrom
      ? all<TeamDayTaskRow>(
          `SELECT * FROM team_day_tasks WHERE date >= ? ${DAY_TASK_ORDER}`,
          teamFrom,
        )
      : all<TeamDayTaskRow>(`SELECT * FROM team_day_tasks ${DAY_TASK_ORDER}`);
    for (const r of days) (team.days[r.date] ??= []).push(toDayTask(r));
    for (const r of all<{ member_id: string; date: string; hours: number }>(
      'SELECT * FROM team_schedule ORDER BY member_id, date',
    ))
      (team.schedule[r.member_id] ??= {})[r.date] = r.hours;
    const dayTemplates = all<TeamDayTemplateRow>(
      'SELECT * FROM team_day_templates ORDER BY pos',
    ).map(toDayTemplate);
    if (dayTemplates.length) team.dayTemplates = dayTemplates;
    const of = all<{ date: string; template_id: string }>(
      'SELECT * FROM team_day_template_of ORDER BY date',
    );
    if (of.length) team.dayTemplateOf = Object.fromEntries(of.map((r) => [r.date, r.template_id]));
    return team;
  };
  const insertDayTask = (date: string, t: TeamDayTask, pos: number) =>
    run(
      `INSERT INTO team_day_tasks (id, date, template_id, title, description, minutes, points,
       special, single, kind, room_id, member_id, done_at, pos)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      t.id,
      date,
      t.templateId ?? null,
      t.title,
      t.description,
      t.minutes,
      t.points,
      t.special ? 1 : 0,
      t.single ? 1 : 0,
      t.kind ?? null,
      t.roomId ?? null,
      t.memberId ?? null,
      t.doneAt ?? null,
      pos,
    );
  const insertTemplate = (t: TaskTemplate, pos: number) =>
    run(
      `INSERT INTO team_templates (id, title, description, minutes, points, special, single, kind,
       color, titles, descriptions, every_days, guide_topic_id, pos)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      t.id,
      t.title,
      t.description,
      t.minutes,
      t.points,
      t.special ? 1 : 0,
      t.single ? 1 : 0,
      t.kind ?? null,
      t.color ?? null,
      namesJson(t.titles),
      namesJson(t.descriptions),
      t.everyDays ?? null,
      t.guideTopicId ?? null,
      pos,
    );
  const insertDayTemplate = (x: DayTemplate, pos: number) =>
    run(
      'INSERT INTO team_day_templates (id, name, pos, tasks) VALUES (?, ?, ?, ?)',
      x.id,
      x.name,
      pos,
      JSON.stringify(x.tasks),
    );
  const insertMember = (m: TeamMember, pos: number) =>
    run(
      `INSERT INTO team_members (id, name, archived, salute, look, color, pos)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      m.id,
      m.name,
      m.archived ? 1 : 0,
      saluteJson(m.salute),
      lookJson(m.look),
      m.color ?? null,
      pos,
    );
  /** The guides and their topics, in `pos` order, normalized (never image bytes). */
  const readGuides = (): GuideData => {
    const guides = all<GuideRow>('SELECT * FROM guides ORDER BY pos').map(toGuide);
    const topics = all<GuideTopicRow>(
      `SELECT t.* FROM guide_topics t JOIN guides g ON g.id = t.guide_id
       ORDER BY g.pos, t.pos`,
    ).map(toTopic);
    return normalizeGuides({ guides, topics });
  };
  /** Replaces the guide text tables with `data` (normalized); images and reads are left alone. */
  const writeGuides = (data: GuideData) => {
    const clean = normalizeGuides(data);
    run('DELETE FROM guide_topics');
    run('DELETE FROM guides');
    const g = prepare('INSERT INTO guides (id, title, titles, pos) VALUES (?, ?, ?, ?)');
    for (const x of clean.guides) g.run(x.id, x.title, namesJson(x.titles), x.pos);
    const t = prepare(
      `INSERT INTO guide_topics (id, guide_id, title, titles, text, texts, photos, checklist, revised_at, pos)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    for (const x of clean.topics)
      t.run(
        x.id,
        x.guideId,
        x.title,
        namesJson(x.titles),
        x.text,
        namesJson(x.texts),
        JSON.stringify(x.photos),
        x.checklist?.length ? JSON.stringify(x.checklist) : null,
        x.revisedAt,
        x.pos,
      );
  };
  /** Deletes the images no topic's photos refer to any more. */
  /** The ids of the images some topic's album refers to. */
  const usedGuideImages = () => {
    const used = new Set<string>();
    for (const row of all<{ photos: string }>('SELECT photos FROM guide_topics')) {
      try {
        for (const p of JSON.parse(row.photos) as GuidePhoto[]) if (p?.imageId) used.add(p.imageId);
      } catch {
        // unreadable photos JSON: its images count as unused
      }
    }
    return used;
  };

  /**
   * Deletes unused images after a change; `before` is `usedGuideImages()` taken before it. An image
   * the change dropped goes at once. Another unused one only after `UPLOAD_GRACE_MS`: the editor
   * uploads a photo first and saves the album afterwards (#177).
   */
  const cleanupGuideImages = (before: ReadonlySet<string>) => {
    const used = usedGuideImages();
    const cutoff = new Date(Date.now() - UPLOAD_GRACE_MS).toISOString();
    const images = all<{ id: string; created_at: string }>(
      'SELECT id, created_at FROM guide_images',
    );
    const del = prepare('DELETE FROM guide_images WHERE id = ?');
    for (const { id, created_at } of images)
      if (!used.has(id) && (before.has(id) || created_at < cutoff)) del.run(id);
  };

  /** Replaces the team tables with `team`. */
  const writeTeam = (team: TeamData) => {
    for (const table of TEAM_TABLES) run(`DELETE FROM ${table}`);
    team.members.forEach((m, pos) => insertMember(m, pos));
    withCleaningTemplate(team.templates).forEach((t, pos) => insertTemplate(t, pos));
    for (const [date, tasks] of Object.entries(team.days))
      tasks.forEach((t, pos) => insertDayTask(date, t, pos));
    const hours = prepare('INSERT INTO team_schedule (member_id, date, hours) VALUES (?, ?, ?)');
    for (const [memberId, byDate] of Object.entries(team.schedule))
      for (const [date, h] of Object.entries(byDate)) hours.run(memberId, date, h);
    (team.dayTemplates ?? []).forEach((x, pos) => insertDayTemplate(x, pos));
    for (const [date, id] of Object.entries(team.dayTemplateOf ?? {}))
      run('INSERT INTO team_day_template_of (date, template_id) VALUES (?, ?)', date, id);
  };

  const snapshot = ({ teamFrom, guides }: SnapshotOptions = {}): SnapshotData => {
    const data: SnapshotData = emptyStockData();
    const items = new Map<string, Item>();
    for (const r of readNamed('items')) {
      const item: Item = { ...r, multipliers: {} };
      items.set(r.id, item);
      data.items.push(item);
    }
    for (const r of all<MultiplierRow>('SELECT * FROM multipliers ORDER BY rowid')) {
      const item = items.get(r.item_id);
      if (item) item.multipliers[r.group_id] = r.qty;
    }
    data.groups = all<NamedRow>('SELECT id, name FROM groups ORDER BY pos');
    data.locations = all<NamedRow>('SELECT id, name FROM locations ORDER BY pos');
    for (const { item_id, date, ...rec } of all<RecordRow>(
      'SELECT * FROM records ORDER BY rowid',
    )) {
      const clean = cleanRecord(rec);
      if (clean) (data.records[item_id] ??= {})[date] = clean;
    }
    for (const r of all<DepartureRow>('SELECT * FROM departures ORDER BY rowid')) {
      (data.groupRecords[r.group_id] ??= {})[r.date] = { d: r.d };
    }
    for (const r of all<CountRow>('SELECT * FROM counts ORDER BY rowid')) {
      ((data.counts[r.date] ??= {})[r.location_id] ??= {})[r.item_id] = r.value;
    }
    data.tasks = readTasks();
    data.taskGroups = readTaskGroups();
    for (const r of all<{ date: string; task_id: string; at: string }>(
      'SELECT * FROM checks ORDER BY rowid',
    )) {
      (data.checks[r.date] ??= {})[r.task_id] = r.at;
    }
    for (const r of all<{ date: string; text: string }>('SELECT * FROM notes ORDER BY date')) {
      data.notes[r.date] = r.text;
    }
    data.stockCards = readStockCards();
    data.settings = readSettings();
    data.rooms = all<RoomRow>('SELECT * FROM rooms ORDER BY rowid').map(toRoom);
    data.roomTypes = readNamed('room_types');
    data.roomUnits = readUnits();
    data.roomUnitGroups = readNamed('room_unit_groups');
    data.roomStatuses = all<LocalizedRow & { color: RoomStatus['color'] }>(
      'SELECT id, name, color, names FROM room_statuses ORDER BY pos',
    ).map(toLocalized);
    for (const r of all<UnitStatusRow>('SELECT * FROM unit_status ORDER BY rowid')) {
      (data.unitStatus[r.room_id] ??= {})[r.unit_id] = {
        status: r.status_id,
        by: r.by,
        at: r.at,
        ...(r.note && { note: r.note }),
      };
    }
    for (const r of all<CleaningRow>(`SELECT room_id, date, by FROM cleanings ${CLEANING_ORDER}`)) {
      (data.cleanings[r.room_id] ??= []).push({ date: r.date, by: r.by });
    }
    for (const r of all<RoomNoteRow>(`SELECT * FROM room_notes ${ROOM_NOTE_ORDER}`)) {
      (data.roomNotes[r.room_id] ??= []).push({ id: r.id, date: r.date, by: r.by, text: r.text });
    }
    data.team = readTeam(teamFrom);
    if (guides) data.guides = readGuides();
    return data;
  };

  /**
   * Deletes everything and inserts `data` (no backup, no transaction: callers wrap it). Without
   * `data.team` (an old backup) the stored team stays as it is; without `data.guides` the stored
   * guides stay too.
   */
  const fill = (data: SnapshotData) => {
    const team = new Set<string>(TEAM_TABLES);
    const guide = new Set<string>(GUIDE_TABLES);
    for (const table of DATA_TABLES)
      if (!team.has(table) && !guide.has(table)) run(`DELETE FROM ${table}`);
    if (data.team) {
      writeTeam(data.team);
      deleteOrphanMemberAuth(run);
    }
    if (data.guides) {
      const images = usedGuideImages();
      writeGuides(data.guides);
      cleanupGuideImages(images);
      run('DELETE FROM guide_reads WHERE topic_id NOT IN (SELECT id FROM guide_topics)');
    }
    const named = (table: NamedTable, rows: (NamedRow & { names?: LocalizedNames })[]) => {
      if (LOCALIZED_TABLES.has(table)) {
        const stmt = prepare(`INSERT INTO ${table} (id, name, names, pos) VALUES (?, ?, ?, ?)`);
        rows.forEach((r, pos) => stmt.run(r.id, r.name, namesJson(r.names), pos));
      } else {
        const stmt = prepare(`INSERT INTO ${table} (id, name, pos) VALUES (?, ?, ?)`);
        rows.forEach((r, pos) => stmt.run(r.id, r.name, pos));
      }
    };
    named('items', data.items);
    named('groups', data.groups);
    named('locations', data.locations);
    const mult = prepare('INSERT INTO multipliers (item_id, group_id, qty) VALUES (?, ?, ?)');
    const groupIds = new Set(data.groups.map((g) => g.id));
    for (const item of data.items) {
      for (const [groupId, qty] of Object.entries(item.multipliers))
        if (groupIds.has(groupId)) mult.run(item.id, groupId, qty);
    }
    const rec = prepare(
      'INSERT INTO records (item_id, date, c, i, m, mc) VALUES (@item_id, @date, @c, @i, @m, @mc)',
    );
    for (const [itemId, byDate] of Object.entries(data.records)) {
      for (const [date, r] of Object.entries(byDate)) {
        rec.run({
          item_id: itemId,
          date,
          c: r.c ?? null,
          i: r.i ?? null,
          m: r.m ?? null,
          mc: r.mc ?? null,
        });
      }
    }
    const dep = prepare('INSERT INTO departures (group_id, date, d) VALUES (?, ?, ?)');
    for (const [groupId, byDate] of Object.entries(data.groupRecords)) {
      for (const [date, r] of Object.entries(byDate)) dep.run(groupId, date, r.d);
    }
    const count = prepare(
      'INSERT INTO counts (date, location_id, item_id, value) VALUES (?, ?, ?, ?)',
    );
    for (const [date, byLocation] of Object.entries(data.counts)) {
      for (const [locationId, byItem] of Object.entries(byLocation)) {
        for (const [itemId, value] of Object.entries(byItem))
          count.run(date, locationId, itemId, value);
      }
    }
    data.tasks.forEach((t, pos) => insertTask(t, pos));
    writeTaskGroups(data.taskGroups);
    const check = prepare('INSERT INTO checks (date, task_id, at) VALUES (?, ?, ?)');
    for (const [date, byTask] of Object.entries(data.checks)) {
      for (const [taskId, at] of Object.entries(byTask)) check.run(date, taskId, at);
    }
    const note = prepare('INSERT INTO notes (date, text) VALUES (?, ?)');
    for (const [date, text] of Object.entries(data.notes)) note.run(date, text);
    writeStockCards(data.stockCards);
    writeSetting('saluteText', data.settings.saluteText);
    writeSetting('cleanGreenDays', data.settings.cleanGreenDays);
    writeSetting('cleanYellowDays', data.settings.cleanYellowDays);
    writeSetting('rolePermissions', data.settings.rolePermissions);
    writeSetting('teamLevels', data.settings.teamLevels);

    const room = prepare('INSERT INTO rooms (id, number, type_id, note) VALUES (?, ?, ?, ?)');
    for (const r of data.rooms) room.run(r.id, r.number, r.type ?? null, r.note ?? null);
    named('room_types', data.roomTypes);
    named('room_unit_groups', data.roomUnitGroups);
    const unitRow = prepare(
      'INSERT INTO room_units (id, name, names, group_id, pos) VALUES (?, ?, ?, ?, ?)',
    );
    data.roomUnits.forEach((u, pos) =>
      unitRow.run(u.id, u.name, namesJson(u.names), u.group ?? null, pos),
    );
    if (data.roomStatuses.length) writeRoomStatuses(data.roomStatuses);
    const unit = prepare(
      'INSERT INTO unit_status (room_id, unit_id, status_id, by, at, note) VALUES (?, ?, ?, ?, ?, ?)',
    );
    for (const [roomId, byUnit] of Object.entries(data.unitStatus)) {
      for (const [unitId, u] of Object.entries(byUnit))
        unit.run(roomId, unitId, u.status, u.by, u.at, u.note ?? null);
    }
    // oldest first, so a later rowid = newer (CLEANING_ORDER); `at` isn't in the backup
    const clean = prepare('INSERT INTO cleanings (room_id, date, by, at) VALUES (?, ?, ?, ?)');
    for (const [roomId, list] of Object.entries(data.cleanings)) {
      for (const c of [...list].reverse()) clean.run(roomId, c.date, c.by, '');
    }
    const noteRow = prepare(
      'INSERT INTO room_notes (id, room_id, date, by, text, at) VALUES (?, ?, ?, ?, ?, ?)',
    );
    for (const [roomId, list] of Object.entries(data.roomNotes)) {
      for (const n of [...list].reverse()) noteRow.run(n.id, roomId, n.date, n.by, n.text, '');
    }
  };

  return {
    nextPos,
    readStockCards,
    writeStockCards,
    readSettings,
    writeSetting,
    readNamed,
    reorderRows,
    readUnits,
    readRoom,
    hasRow,
    readRoomStatuses,
    writeRoomStatuses,
    readCleanings,
    readRoomNotes,
    readTasks,
    readTask,
    insertTask,
    updateTask,
    readTaskGroups,
    writeTaskGroups,
    dayChecks,
    hasItem,
    readItem,
    readTeam,
    insertDayTask,
    insertDayTemplate,
    insertTemplate,
    insertMember,
    readGuides,
    writeGuides,
    usedGuideImages,
    cleanupGuideImages,
    snapshot,
    fill,
  };
}

/** create / rename / delete for the { id, name } lists; `onDelete` drops dependent rows. */
export const namedRepo = <
  T extends Group | Location | TaskGroup | RoomType | RoomUnit | RoomUnitGroup,
>(
  ctx: Ctx,
  table: NamedTable,
  onDelete: (id: string) => void,
): NamedRepo<T> => {
  const { run, get, write } = ctx;
  const { nextPos } = createRows(ctx);
  /** In a table with per-language names, `lang` renames only that version (`renameIn`). */
  const renameLocalized = (id: string, name: string, lang?: NameLang) => {
    const row = get<LocalizedRow>(`SELECT id, name, names FROM ${table} WHERE id = ?`, id);
    if (!row) return null;
    const next = renameIn(toLocalized(row), name, lang);
    run(
      `UPDATE ${table} SET name = ?, names = ? WHERE id = ?`,
      next.name,
      namesJson(next.names),
      id,
    );
    return next as T;
  };
  return {
    async create(name, lang) {
      return write(() => {
        if (!LOCALIZED_TABLES.has(table)) {
          const row = { id: randomUUID(), name };
          run(
            `INSERT INTO ${table} (id, name, pos) VALUES (?, ?, ?)`,
            row.id,
            name,
            nextPos(table),
          );
          return row as T;
        }
        const row = { id: randomUUID(), ...createdName(name, lang) };
        run(
          `INSERT INTO ${table} (id, name, names, pos) VALUES (?, ?, ?, ?)`,
          row.id,
          name,
          namesJson(row.names),
          nextPos(table),
        );
        return row as T;
      });
    },
    async rename(id, name, lang) {
      return write(() => {
        if (LOCALIZED_TABLES.has(table)) return renameLocalized(id, name, lang);
        return run(`UPDATE ${table} SET name = ? WHERE id = ?`, name, id).changes
          ? ({ id, name } as T)
          : null;
      });
    },
    async delete(id) {
      return write(() => {
        if (!run(`DELETE FROM ${table} WHERE id = ?`, id).changes) return false;
        onDelete(id);
        return true;
      });
    },
  };
};
