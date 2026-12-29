import type { RolePermissions } from './auth';
import { addDays, formatDate, parseDateLocal } from './dates';
import type { LocalizedNames } from './names';
import type { TeamData, TeamLevels } from './team';
/**
 * The whole dataset, as stored in data/db.json and returned by GET /api/data.
 * Dates are local-time 'YYYY-MM-DD' strings (see dates.ts), so string comparison sorts them.
 */

export interface Item {
  id: string;
  name: string;
  /** Per-language versions of the name (`names.ts`). */
  names?: LocalizedNames;
  /** Shown data only (`localizeNames`): no version in the UI language. Never stored or sent. */
  nameMissing?: boolean;
  /** Items used per departure, per group: { [groupId]: qty } */
  multipliers: Record<string, number>;
}

/** A room type whose departures consume items (e.g. DOUBLE, TRIPLE). */
export interface Group {
  id: string;
  name: string;
}

/** A place where stock is counted (e.g. "1 level", "Cleaning room"). */
export interface Location {
  id: string;
  name: string;
}

/** What was entered for one item on one day. Missing / null = nothing entered. */
export interface DayRecord {
  /** Extra consumption, added on top of the automatic (departure) consumption. */
  c?: number | null;
  /** Income: stock received. */
  i?: number | null;
  /** Manual end-of-day stock count; resets the running total for that day. */
  m?: number | null;
  /** Manual consumption; replaces automatic + extra consumption. */
  mc?: number | null;
}

/**
 * A daily checklist task; the same list is shown (unticked) every day. Changes apply from the day
 * they were made on, so past days keep the list as it was (rules in checklist.ts).
 */
export interface Task {
  id: string;
  /** The current wording: from the last `earlier` entry's `until` (or always) onwards. */
  name: string;
  /** Instructions shown when the task is opened. '' = none. */
  description: string;
  /** First day it is on the list. Missing = always (tasks from before this was tracked). */
  added?: string;
  /** First day it is no longer on the list. Missing = still on it. */
  removed?: string;
  /** Older wordings, oldest first. Each applied on the days before its `until`. */
  earlier?: TaskWording[];
  /** The `TaskGroup` it is listed in. Missing or unknown = the default group (`groupOf`). */
  group?: string;
}

/**
 * A part of the day's checklist ("Before 11", "Service"…), shown as its own card. Groups are not
 * tracked per day: a rename or a task moved to another group shows on past days too.
 */
export interface TaskGroup {
  id: string;
  /** '' = unnamed (the default group); the client shows a translated title instead. */
  name: string;
}

/** The group every checklist starts with. */
export const DEFAULT_TASK_GROUP_ID = 'default';

export interface TaskWording {
  name: string;
  description: string;
  /** First day it no longer applied. */
  until: string;
}

/** A task as shown on one day: the wording of that day. */
export interface DayTask {
  id: string;
  name: string;
  description: string;
}

export interface DepartureRecord {
  /** Departures (rooms checked out) for a group on that day. */
  d: number;
}

export interface StockData {
  items: Item[];
  groups: Group[];
  locations: Location[];
  /** { [itemId]: { [date]: DayRecord } } */
  records: Record<string, Record<string, DayRecord>>;
  /** { [groupId]: { [date]: { d } } } */
  groupRecords: Record<string, Record<string, DepartureRecord>>;
  /** { [date]: { [locationId]: { [itemId]: count } } }; missing = not counted */
  counts: Record<string, Record<string, Record<string, number>>>;
  /** Daily checklist tasks, in display order (within their group). */
  tasks: Task[];
  /** The checklist's groups, in display order. Never empty (see `taskGroupList`). */
  taskGroups: TaskGroup[];
  /** { [date]: { [taskId]: ISO time it was ticked } }; missing = not done. Kept CHECKLIST_DAYS. */
  checks: Record<string, Record<string, string>>;
  /** { [date]: end-of-day note for the next shift }. Kept CHECKLIST_DAYS. */
  notes: Record<string, string>;
  /** The Stock page's card order as the admin dragged it. [] = the default (STOCK_CARDS). */
  stockCards: StockCard[];
  /** App-wide preferences the admin sets on the Settings page. Unset = the default. */
  settings: AppSettings;
  /** Room cards (the Rooms page sorts them by number, see `sortRooms`). */
  rooms: Room[];
  /** The room types a card can pick, in dropdown order. */
  roomTypes: RoomType[];
  /** The master layout every room shares, in display order (within their group). */
  roomUnits: RoomUnit[];
  /** The groups the units are listed in ("Bathroom"…), in display order. [] only without units. */
  roomUnitGroups: RoomUnitGroup[];
  /** Unit statuses, in order. [] = DEFAULT_ROOM_STATUSES (see `roomStatusList`). */
  roomStatuses: RoomStatus[];
  /** { [roomId]: { [unitId]: current status } }; missing = the first status. */
  unitStatus: Record<string, Record<string, UnitStatus>>;
  /** { [roomId]: general cleanings, newest first }. Pruned after HISTORY_DAYS except each room's latest. */
  cleanings: Record<string, Cleaning[]>;
  /** { [roomId]: notes left with a general cleaning, newest first }. Kept forever. */
  roomNotes: Record<string, RoomNote[]>;
  /** Team members, task library, day tasks and schedule. Missing in old backups (restore keeps
   * the stored team) and in `GET /data` for roles without the `team` permission. */
  team?: TeamData;
}

export interface Room {
  id: string;
  /** The room number as shown ("101", "B2"). Unique. */
  number: string;
  /** A `RoomType` id. Missing = no type. */
  type?: string;
  /** The card's short description ("sea view"). Missing = none. At most ROOM_NOTE_MAX characters. */
  note?: string;
}

export interface RoomType {
  id: string;
  name: string;
  names?: LocalizedNames;
  /** Shown data only (`localizeNames`): no version in the UI language. Never stored or sent. */
  nameMissing?: boolean;
}

/** A part of a room (bed, shower…) whose status is tracked. */
export interface RoomUnit {
  id: string;
  name: string;
  names?: LocalizedNames;
  /** Shown data only (`localizeNames`): no version in the UI language. Never stored or sent. */
  nameMissing?: boolean;
  /** The `RoomUnitGroup` it is listed in. Missing or unknown = the default group (`unitGroupOf`). */
  group?: string;
}

/** A group of room units ("Bathroom", "Electronics"…). Not tracked per day. */
export interface RoomUnitGroup {
  id: string;
  /** '' = unnamed (the group old units were put in); the client shows a translated title. */
  name: string;
  names?: LocalizedNames;
  /** Shown data only (`localizeNames`): no version in the UI language. Never stored or sent. */
  nameMissing?: boolean;
}

/** The group units without one (old data and backups) are put in. */
export const DEFAULT_UNIT_GROUP_ID = 'units';

/** Status colours: the 3 main ones (ok, needs attention, needs fixing), then 7 additional ones. */
export const ROOM_COLORS = [
  'green',
  'yellow',
  'red',
  'blue',
  'purple',
  'orange',
  'teal',
  'pink',
  'brown',
  'grey',
] as const;
export type RoomColor = (typeof ROOM_COLORS)[number];

export interface RoomStatus {
  id: string;
  name: string;
  names?: LocalizedNames;
  /** Shown data only (`localizeNames`): no version in the UI language. Never stored or sent. */
  nameMissing?: boolean;
  color: RoomColor;
}

/** The statuses used while none is stored (fixed ids). */
export const DEFAULT_ROOM_STATUSES: readonly RoomStatus[] = [
  { id: 'ok', name: 'OK', color: 'green' },
  { id: 'attention', name: 'Needs attention', color: 'yellow' },
  { id: 'fix', name: 'Needs fixing', color: 'red' },
];

/** A unit's current status: who set it and when (ISO time), with an optional note. */
export interface UnitStatus {
  status: string;
  by: string;
  at: string;
  note?: string;
}

/** A general cleaning of a room: the local day and the cleaner's name. */
export interface Cleaning {
  date: string;
  by: string;
}

/** A note left with a general cleaning ("stain on the carpet"): its day, who wrote it, the text. */
export interface RoomNote {
  id: string;
  date: string;
  by: string;
  text: string;
}

// ---- Guides ----

/** A guide: a named list of topics. Not part of `StockData`: loaded only when a guide page opens. */
export interface Guide {
  id: string;
  /** Base title. */
  title: string;
  /** Per-language versions of `title`. */
  titles?: LocalizedNames;
  /** Order of the guides (and topics within them). */
  pos: number;
}

/** A photo of a topic: the image bytes stay in the DB file, never in `StockData` or a backup. */
export interface GuidePhoto {
  imageId: string;
  caption: string;
  captions?: LocalizedNames;
  w: number;
  h: number;
  /** ✅ / ❌ corner badge for a "right / wrong" example photo. */
  tone?: 'do' | 'dont';
}

/** A checklist point of a topic (read-only: the staff tick it on paper). */
export interface GuidePoint {
  id: string;
  text: string;
  texts?: LocalizedNames;
}

export interface GuideTopic {
  id: string;
  guideId: string;
  title: string;
  titles?: LocalizedNames;
  /** '' = no text. */
  text: string;
  texts?: LocalizedNames;
  /** The album, in display order. */
  photos: GuidePhoto[];
  /** Missing = no checklist. */
  checklist?: GuidePoint[];
  /** ISO time its content last changed (see `guideMark`). Reordering doesn't change it. */
  revisedAt: string;
  pos: number;
}

/** Everything `/guides` returns (`GET /guides`): guides and their topics, text only. */
export interface GuideData {
  guides: Guide[];
  topics: GuideTopic[];
}

/** A task's guide button, by its last read time: `guideMark` in `shared/src/guides.ts`. */
export type GuideMark = 'unread' | 'read' | 'updated';

/** Days since the last general cleaning: green up to `green`, yellow up to `yellow`, red above. */
export interface CleanThresholds {
  green: number;
  yellow: number;
}

export const DEFAULT_CLEAN_DAYS: Readonly<CleanThresholds> = { green: 15, yellow: 29 };

export const ROOM_NOTE_MAX = 500;

export interface AppSettings {
  /** The word the fireworks spell when a checklist group's last task is ticked. Unset = DEFAULT_SALUTE_TEXT. */
  saluteText?: string;
  /** Days a general cleaning stays green. Unset = DEFAULT_CLEAN_DAYS.green. Always < cleanYellowDays. */
  cleanGreenDays?: number;
  /** Days a general cleaning stays yellow (red after). Unset = DEFAULT_CLEAN_DAYS.yellow. */
  cleanYellowDays?: number;
  /** What the housekeeper and reception may do. Unset = DEFAULT_ROLE_PERMISSIONS (never stored equal to it). */
  rolePermissions?: RolePermissions;
  /** Month level thresholds (% of the possible points). Unset = DEFAULT_TEAM_LEVELS (never stored equal to it). */
  teamLevels?: TeamLevels;
}

export const DEFAULT_SALUTE_TEXT = 'Tubli!';
/** Longer text would not fit across a phone screen as fireworks. */
export const SALUTE_TEXT_MAX = 12;

/** The cards on the Stock page, in their default order. */
export const STOCK_CARDS = ['departures', 'items', 'overview'] as const;
export type StockCard = (typeof STOCK_CARDS)[number];

/** The saved card order completed with the cards it doesn't list, in their default order. */
export const stockCardOrder = (saved: readonly StockCard[]): StockCard[] => [
  ...new Set([...saved, ...STOCK_CARDS]),
];

/**
 * The history window: the date switcher goes back this many days, and the server deletes older
 * checklist ticks/notes and (2 days before that) stock data.
 */
export const HISTORY_DAYS = 30;
/** Checklist ticks and notes older than this many days are deleted by the server. */
export const CHECKLIST_DAYS = HISTORY_DAYS;
/** The date switcher goes this many days past today (departures planned ahead). */
export const DAYS_AHEAD = 7;
/** Days past `DAYS_AHEAD` still taken: a client's "today" may be ahead of the server's. */
const DAYS_AHEAD_SLACK = 2;

/** The latest day stock figures can be saved for (and the Excel export reads), given `today`. */
export const lastStockDate = (today: string): string =>
  formatDate(addDays(parseDateLocal(today), DAYS_AHEAD + DAYS_AHEAD_SLACK));

export const emptyStockData = (): StockData => ({
  items: [],
  groups: [],
  locations: [],
  records: {},
  groupRecords: {},
  counts: {},
  tasks: [],
  taskGroups: [{ id: DEFAULT_TASK_GROUP_ID, name: '' }],
  checks: {},
  notes: {},
  stockCards: [],
  settings: {},
  rooms: [],
  roomTypes: [],
  roomUnits: [],
  roomUnitGroups: [],
  roomStatuses: [],
  unitStatus: {},
  cleanings: {},
  roomNotes: {},
});

export type DayChecks = Record<string, string>;

export type DayCounts = Record<string, Record<string, number>>;

export interface ApiErrorBody {
  error: { message: string; code: string; details?: unknown };
}
