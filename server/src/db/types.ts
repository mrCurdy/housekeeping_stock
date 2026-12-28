import type {
  AppSettings,
  MemberLookInput,
  MemberSaluteInput,
  Cleaning,
  CleaningInput,
  DayChecks,
  DayCounts,
  DayRecord,
  Group,
  Guide,
  GuideCreateInput,
  GuideData,
  GuidePatchInput,
  GuideTopic,
  Item,
  ItemPatchInput,
  Location,
  NameLang,
  PinRole,
  RecordPatchInput,
  Role,
  Room,
  RoomNote,
  RoomNoteCreateInput,
  RoomCreateInput,
  RoomPatchInput,
  RoomStatus,
  RoomStatusCreateInput,
  RoomStatusPatchInput,
  RoomType,
  RoomUnit,
  RoomUnitGroup,
  StockCard,
  SettingsPatchInput,
  StockData,
  TaskTemplate,
  DayTemplate,
  TeamData,
  TeamDayTask,
  TeamMember,
  Task,
  TaskGroup,
  TaskPatchInput,
  TopicCreateInput,
  TopicPatchInput,
  UnitStatus,
  UnitStatusInput,
  TaskRoom,
} from '@app/shared';

/**
 * Repository contracts. Routes depend only on these interfaces, so adding a storage driver
 * (SQLite, Postgres, …) never touches the routes: implement `Db` in db/<driver>/ and pick it in db/index.ts.
 * Methods that target a missing item/group/room return null (or false); routes turn that into a 404.
 */

export interface NamedRepo<T> {
  /** `lang`: the UI language it is created in, stored as that version too (localized lists only). */
  create(name: string, lang?: NameLang): Promise<T>;
  /** `lang`: rename only that language's version (lists with localized names); missing = the base name. */
  rename(id: string, name: string, lang?: NameLang): Promise<T | null>;
  delete(id: string): Promise<boolean>;
}

export interface ItemRepo extends Omit<NamedRepo<Item>, 'rename'> {
  update(id: string, patch: ItemPatchInput): Promise<Item | null>;
}

export interface RecordRepo {
  /** Merges the given fields into an item's day record; null clears a field. Returns the record. */
  patch(itemId: string, date: string, patch: RecordPatchInput): Promise<DayRecord | null>;
}

export interface DepartureRepo {
  /** null or 0 clears it. Returns false when the group doesn't exist. */
  set(groupId: string, date: string, departures: number | null): Promise<boolean>;
}

export interface CountRepo {
  /** Stores one room count (null = not counted) and returns all counts of that day. */
  set(
    date: string,
    locationId: string,
    itemId: string,
    value: number | null,
  ): Promise<DayCounts | null>;
}

export interface TaskRepo {
  /** Changes apply from the day `from` onwards; earlier days keep the list as it was. */
  create(name: string, description: string, from: string, group?: string): Promise<Task>;
  update(id: string, patch: TaskPatchInput): Promise<Task | null>;
  /** Takes the task off the list from `from` on (dropping its ticks from then on). */
  delete(id: string, from: string): Promise<boolean>;
  /**
   * Puts the listed tasks first, in that order, and `move.id` into group `move.group` (ignored
   * when either is unknown). Returns the whole list.
   */
  reorder(ids: string[], move?: { id: string; group: string }): Promise<Task[]>;
}

/** The checklist's groups. There is always at least one. */
export interface TaskGroupRepo extends Omit<NamedRepo<TaskGroup>, 'delete'> {
  /**
   * Deletes a group; its tasks move to the group above it (or below, for the first one).
   * 'last' (nothing deleted) when it is the only group.
   */
  delete(id: string): Promise<boolean | 'last'>;
  /** Puts the listed groups first, in that order. Returns all groups. */
  reorder(ids: string[]): Promise<TaskGroup[]>;
}

export interface ChecklistRepo {
  /**
   * Ticks (stores the current time) or unticks a task, or one checklist line of its instructions
   * (`item`); returns that day's ticks.
   */
  setDone(date: string, taskId: string, done: boolean, item?: string): Promise<DayChecks | null>;
  /** '' (or only spaces) clears the note. */
  setNote(date: string, text: string): Promise<void>;
}

export interface StockCardRepo {
  /** Saves the Stock page's card order (unlisted cards follow in the default order); returns it. */
  reorder(order: StockCard[]): Promise<StockCard[]>;
}

export interface SettingsRepo {
  /** All settings (a missing one = its default). The auth guard reads it once per request. */
  read(): Promise<AppSettings>;
  /** Changes the listed settings ('' resets one to its default); returns all of them. */
  update(patch: SettingsPatchInput): Promise<AppSettings>;
}

/** Room cards. `'duplicate'`: another card already has that number. */
export interface RoomRepo {
  /** null: unknown room type (`type: ''` = none). */
  create(input: RoomCreateInput): Promise<Room | null | 'duplicate'>;
  /** Only the given fields change; `type: ''` and `note: ''` clear them. null: unknown room or type. */
  update(id: string, patch: RoomPatchInput): Promise<Room | null | 'duplicate'>;
  /** Deletes the card with its unit statuses, cleanings and notes. */
  delete(id: string): Promise<boolean>;
  /** Sets a unit's current status (now as `at`). null: unknown room, unit or status. */
  setUnitStatus(roomId: string, unitId: string, input: UnitStatusInput): Promise<UnitStatus | null>;
  /**
   * Records a general cleaning, and its note (if any) dated that day. Returns the room's cleanings
   * and notes, newest first. null: unknown room.
   */
  addCleaning(
    roomId: string,
    input: CleaningInput,
  ): Promise<{ cleanings: Cleaning[]; notes: RoomNote[] } | null>;
  /** Deletes all of the room's cleanings (notes stay). false: unknown room. */
  clearCleanings(roomId: string): Promise<boolean>;
  /** Adds a note on `date` without a cleaning; returns the room's notes, newest first. null: unknown room. */
  addNote(roomId: string, date: string, input: RoomNoteCreateInput): Promise<RoomNote[] | null>;
  /**
   * A cleaning task's room for `/me/day`: number, type, the last 20 notes and the latest cleaning
   * other than `own` (the task's own one: its date + done time). null = no such room.
   */
  taskRoom(roomId: string, own?: { date: string; at: string }): Promise<TaskRoom | null>;
  /** Changes a note's text; returns the note. null: unknown note. */
  editNote(id: string, text: string): Promise<RoomNote | null>;
  /** false: unknown note. */
  deleteNote(id: string): Promise<boolean>;
}

/** A master list (room units, room types): create / rename / delete / reorder. */
export interface OrderedRepo<T> extends NamedRepo<T> {
  /** Puts the listed ids first, in that order. Returns the whole list. */
  reorder(ids: string[]): Promise<T[]>;
}

/** Room units: each is in a group (`RoomUnitGroupRepo`). */
export interface RoomUnitRepo extends OrderedRepo<RoomUnit> {
  /** In `group`; a missing or unknown one = the first group (created as the default when none). */
  create(name: string, group?: string, lang?: NameLang): Promise<RoomUnit>;
  /**
   * Puts the listed units first, in that order, and `move.id` into group `move.group` (ignored
   * when either is unknown). Returns the whole list.
   */
  reorder(ids: string[], move?: { id: string; group: string }): Promise<RoomUnit[]>;
}

export interface RoomUnitGroupRepo extends Omit<OrderedRepo<RoomUnitGroup>, 'delete'> {
  /** 'notEmpty' (nothing deleted) while units are in it. */
  delete(id: string): Promise<boolean | 'notEmpty'>;
}

/** Unit statuses. Stored only once changed: until then the defaults are used (and get stored). */
export interface RoomStatusRepo {
  create(input: RoomStatusCreateInput): Promise<RoomStatus>;
  update(id: string, patch: RoomStatusPatchInput): Promise<RoomStatus | null>;
  /** Its units go back to the first status. 'last' (nothing deleted) when it is the only one. */
  delete(id: string): Promise<boolean | 'last'>;
  reorder(ids: string[]): Promise<RoomStatus[]>;
}

/** The Team stage: members, the task library, day tasks (copies of templates), the schedule. */
export interface TeamRepo {
  /** null = no such member. */
  member(id: string): Promise<TeamMember | null>;
  addMember(name: string): Promise<TeamMember>;
  /** `archived: false` clears the flag. null = no such member. */
  /** `salute` replaces the member's fireworks (one with no real values clears them). */
  /** `color` (#054): the admin's board colour; null clears. */
  /** `look` merges into the member's colours (a missing field keeps its value; defaults clear). */
  patchMember(
    id: string,
    patch: {
      name?: string;
      archived?: boolean;
      salute?: MemberSaluteInput;
      look?: MemberLookInput;
      /** #054: the board colour; null clears. */
      color?: TeamMember['color'] | null;
    },
  ): Promise<TeamMember | null>;
  /** 'notEmpty' (nothing deleted) while the member has any day task; also drops their schedule. */
  removeMember(id: string): Promise<boolean | 'notEmpty'>;
  /** The listed ids first, in that order; returns every member. */
  orderMembers(ids: string[]): Promise<TeamMember[]>;
  /** `lang`: the UI language, also stored as that version of title and description (#055). */
  addTemplate(
    t: Omit<TaskTemplate, 'id' | 'special' | 'single' | 'titles' | 'descriptions'> & {
      special?: boolean;
      single?: boolean;
      lang?: NameLang;
    },
  ): Promise<TaskTemplate>;
  /**
   * `special` / `single: false` and `color: null` clear. With `lang`, title and description change
   * only that language's version (`retitleTemplate`). Planned day tasks keep their copy. null = no
   * such template.
   */
  patchTemplate(
    id: string,
    patch: Partial<
      Omit<
        TaskTemplate,
        | 'id'
        | 'special'
        | 'single'
        | 'color'
        | 'titles'
        | 'descriptions'
        | 'everyDays'
        | 'guideTopicId'
      >
    > & {
      special?: boolean;
      single?: boolean;
      color?: TaskTemplate['color'] | null;
      everyDays?: number | null;
      /** null = remove the guide link. */
      guideTopicId?: string | null;
      lang?: NameLang;
    },
  ): Promise<TaskTemplate | null>;
  /** Day tasks copied from it stay. 'builtIn' (nothing deleted) = the General cleaning template. */
  removeTemplate(id: string): Promise<boolean | 'builtIn'>;
  /** Library tasks linking a guide topic: `{ [templateId]: topicId }` (for `/me/day`). */
  templateLinks(): Promise<Record<string, string>>;
  /** The listed ids first, in that order; returns the library. */
  orderTemplates(ids: string[]): Promise<TaskTemplate[]>;
  /**
   * Copies the template into `date`, for `memberId` or the pool, at `index` of that list (default:
   * last). undefined = no such template.
   */
  addDayTask(
    date: string,
    templateId: string,
    memberId?: string,
    index?: number,
  ): Promise<TeamDayTask | undefined>;
  /** `count` copies of the template, consecutive from `index` (default: last), in one transaction. */
  addDayTasks(
    date: string,
    templateId: string,
    count: number,
    memberId?: string,
    index?: number,
  ): Promise<TeamDayTask[] | undefined>;
  /**
   * Copies every task of `date` (unassigned, not done, cleaning without a room) to `next`, after
   * deleting the open tasks there (done ones stay). Returns the whole of `next`.
   */
  copyDayToNext(date: string, next: string): Promise<TeamDayTask[]>;
  /**
   * #065: a new Day template named `name` from `date`'s tasks (`toDayTemplateTask`, Day order);
   * `date` remembers it. 'nameTaken' = another template has that name (case-insensitive).
   */
  saveDayTemplate(name: string, date: string): Promise<DayTemplate | 'nameTaken'>;
  /** Rename and/or overwrite the tasks with `fromDate`'s. null = not found. */
  patchDayTemplate(
    id: string,
    patch: { name?: string; fromDate?: string },
  ): Promise<DayTemplate | null | 'nameTaken'>;
  /** Deletes it; days that pointed to it forget it (their tasks stay). */
  removeDayTemplate(id: string): Promise<boolean>;
  /**
   * Replaces `date`'s open tasks (done ones stay) with copies of the template's tasks in the pool,
   * and `date` remembers it. Returns the whole day; null = no such template.
   */
  applyDayTemplate(date: string, id: string): Promise<TeamDayTask[] | null>;
  /** To a member or the pool (null), at `index` of that list (default: last). null = not found. */
  moveDayTask(
    date: string,
    id: string,
    memberId: string | null,
    index?: number,
  ): Promise<TeamDayTask | null>;
  /**
   * Sets `doneAt` (ISO now) or clears it. null = not found. A cleaning task also records the room's
   * cleaning (by the assigned member's name, else 'Admin') or, undone, deletes exactly that one;
   * 'noRoom' (nothing changed) = it has no room or the room was removed.
   */
  setDone(date: string, id: string, done: boolean): Promise<TeamDayTask | null | 'noRoom'>;
  /**
   * A cleaning task's room (null clears it). null = task not found; 'notCleaning' = an ordinary
   * task; 'noRoom' = unknown room; 'duplicate' = the room is on another cleaning task that day;
   * 'done' = the task is done.
   */
  setDayTaskRoom(
    date: string,
    id: string,
    roomId: string | null,
  ): Promise<TeamDayTask | null | 'notCleaning' | 'noRoom' | 'duplicate' | 'done'>;
  /**
   * Sets the minutes of the given copies (done ones too) and scales each one's points
   * (`scalePoints`), in one transaction. undefined = an id is missing (nothing changed).
   */
  setDayTaskMinutes(
    date: string,
    ids: string[],
    minutes: number,
  ): Promise<TeamDayTask[] | undefined>;
  removeDayTask(date: string, id: string): Promise<boolean>;
  /** 0 (or less) deletes the day (= off). */
  setHours(memberId: string, date: string, hours: number): Promise<void>;
  /** A member's tasks on `date`, in day order; with `lang`, titles shown in it (`localizeTask`). */
  memberDayTasks(date: string, memberId: string, lang?: NameLang): Promise<TeamDayTask[]>;
  /**
   * A member's month `YYYY-MM` as a small `TeamData` (no members or library): only their done
   * tasks and their schedule of that month, enough for `monthScore` (and, with that day's
   * tasks added, `dayScore`).
   */
  memberMonth(memberId: string, month: string): Promise<TeamData>;
}

/** A guide photo's bytes and size (the bytes stay in the DB file, never in backups). */
export interface GuideImageInput {
  mime: string;
  w: number;
  h: number;
  /** Full-size image bytes. */
  data: Uint8Array;
  /** 480 px thumbnail bytes. */
  thumb: Uint8Array;
}

export interface GuideImageInfo {
  id: string;
  w: number;
  h: number;
}

export interface GuideImageFile {
  mime: string;
  data: Uint8Array;
}

/** Guides, their topics and photo albums; read marks per member. */
export interface GuideRepo {
  /** All guides and their topics (text only, no image bytes), ordered by `pos`. */
  list(): Promise<GuideData>;
  /** `lang`: the UI language it is created in, also stored as that version of `title`. */
  createGuide(input: GuideCreateInput): Promise<Guide>;
  /** null = no such guide. With `lang`, only that language's title version changes. */
  patchGuide(id: string, input: GuidePatchInput): Promise<Guide | null>;
  /** Deletes the guide, its topics and their images; template links are left (readers see no topic). */
  deleteGuide(id: string): Promise<boolean>;
  /** Puts the listed guides first, in that order; returns all guides. */
  orderGuides(ids: string[]): Promise<Guide[]>;
  /** null = no such guide. */
  createTopic(guideId: string, input: TopicCreateInput): Promise<GuideTopic | null>;
  /**
   * Changes the given fields (with `lang`, only that language's title/text version), sets
   * `revisedAt` unless `minor`, and removes the images no topic uses any more. null = no such topic.
   */
  patchTopic(id: string, input: TopicPatchInput): Promise<GuideTopic | null>;
  /** Deletes the topic and the images no topic uses any more; template links are left. */
  deleteTopic(id: string): Promise<boolean>;
  /** Puts the listed topics of `guideId` first, in that order; null = no such guide. */
  orderTopics(guideId: string, ids: string[]): Promise<GuideTopic[] | null>;
  addImage(input: GuideImageInput): Promise<GuideImageInfo>;
  /** null = no such image. `size` defaults to `'full'`. */
  getImage(id: string, size?: 'full' | 'thumb'): Promise<GuideImageFile | null>;
  /** Whether a topic with this id exists (task link validation). */
  hasTopic(id: string): Promise<boolean>;
  /** The topics' revision times: `{ [topicId]: revisedAt }` (for task guide marks). */
  revisions(): Promise<Record<string, string>>;
  /** A member's read marks: `{ [topicId]: readAt }`. */
  reads(memberId: string): Promise<Record<string, string>>;
  /** Marks a topic read (default: now) and returns the mark; null = no such topic. */
  setRead(
    memberId: string,
    topicId: string,
    readAt?: string,
  ): Promise<{ topicId: string; readAt: string } | null>;
}

/** Login storage. Not part of StockData: backups and restores never touch it. */
export interface AuthRepo {
  /** Stored PIN hashes by role (a role without a PIN is missing). */
  pinHashes(): Promise<Partial<Record<PinRole, string>>>;
  setPinHash(role: PinRole, hash: string): Promise<void>;
  /**
   * `linkId`: the QR link a session was opened from (revoking it ends the session); `memberId`: the
   * team member whose personal PIN opened it.
   */
  createSession(tokenHash: string, role: Role, linkId?: string, memberId?: string): Promise<void>;
  /**
   * The role (and member, name read live) of a session, or null when it doesn't exist (any more,
   * including one older than a year, which is removed)
   * or its member is archived or deleted.
   */
  session(tokenHash: string): Promise<{ role: Role; member?: { id: string; name: string } } | null>;
  deleteSession(tokenHash: string): Promise<void>;
  /**
   * Logs out every shared-PIN session of a role (QR and member sessions stay), except `keep` (a
   * token hash).
   */
  deleteSessions(role: Role, keep?: string): Promise<void>;
  /** Personal PIN hashes of every member that has one (archived included). */
  memberPins(): Promise<{ memberId: string; hash: string; archived: boolean }[]>;
  setMemberPinHash(memberId: string, hash: string): Promise<void>;
  /** Logs out every session of a member. */
  deleteMemberSessions(memberId: string): Promise<void>;
  /** Deletes a member's PIN and sessions (the member was deleted). */
  deleteMemberAuth(memberId: string): Promise<void>;
  /** The QR link (there is at most one), or null. */
  qrLink(): Promise<{ id: string; createdAt: string } | null>;
  /** Replaces the QR link: the old one and its sessions are deleted. */
  setQrLink(id: string, tokenHash: string): Promise<{ id: string; createdAt: string }>;
  /** Deletes the QR link and its sessions. */
  deleteQrLink(): Promise<void>;
  /** The id of the QR link with this token hash, or null. */
  qrLinkId(tokenHash: string): Promise<string | null>;
}

export type DbDriver = 'sqlite';

export interface SnapshotOptions {
  /** Only team day tasks on or after this date (the polled `/data`); the rest is complete. */
  teamFrom?: string;
  /** Include the guides' text (the daily backup and `/data?full=1`); images are never included. */
  guides?: boolean;
}

/** The dataset plus optional guide text (backup / snapshot format). */
export type SnapshotData = StockData & { guides?: GuideData };

export interface Db {
  driver: DbDriver;
  /** The whole dataset (the client computes stock from it); `teamFrom` windows the team's days. */
  snapshot(opts?: SnapshotOptions): Promise<SnapshotData>;
  /**
   * Replaces everything (backup restore; without `guides` the stored guides stay). `keepCopy`: first
   * save the current data to a new file in backups/; rejects, changing nothing, if that fails.
   */
  replace(data: SnapshotData, opts?: { keepCopy?: boolean }): Promise<void>;
  items: ItemRepo;
  groups: NamedRepo<Group>;
  /** Removing a room keeps its counts: they still count in the stock totals. */
  locations: NamedRepo<Location>;
  records: RecordRepo;
  departures: DepartureRepo;
  counts: CountRepo;
  tasks: TaskRepo;
  taskGroups: TaskGroupRepo;
  /** Ticks and notes older than CHECKLIST_DAYS are deleted (on start and with every change). */
  checklist: ChecklistRepo;
  stockCards: StockCardRepo;
  settings: SettingsRepo;
  rooms: RoomRepo;
  /** Removing a unit removes its status on every card. */
  roomUnits: RoomUnitRepo;
  /** A group with units isn't deleted. */
  roomUnitGroups: RoomUnitGroupRepo;
  /** Removing a type clears it on its cards. */
  roomTypes: OrderedRepo<RoomType>;
  roomStatuses: RoomStatusRepo;
  /** Day tasks and schedule older than TEAM_HISTORY_DAYS are deleted (like the checklist). */
  team: TeamRepo;
  guides: GuideRepo;
  auth: AuthRepo;
  /** Create tables / files. Must be idempotent. */
  init(): Promise<void>;
  close(): Promise<void>;
}
