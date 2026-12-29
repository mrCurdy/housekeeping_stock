import { z } from 'zod';
import {
  backupRolePermissionsSchema,
  isDefaultRolePermissions,
  pinSchema,
  rolePermissionsSchema,
  STAFF_ROLES,
} from './auth';
import { pruneTasks, taskGroupList } from './checklist';
import {
  GUIDE_CAPTION_MAX,
  GUIDE_PHOTOS_MAX,
  GUIDE_POINTS_MAX,
  GUIDE_POINT_TEXT_MAX,
  GUIDE_TITLE_MAX,
  GUIDE_TOPIC_TEXT_MAX,
  normalizeGuides,
} from './guides';
import { formatDate, parseDateLocal } from './dates';
import { cleanNames, NAME_LANGS, type LocalizedNames, type NameLang } from './names';
import { roomStatusList, unitGroupList, unitGroupOf } from './rooms';
import {
  isDefaultTeamLevels,
  normalizeTeam,
  PALETTES,
  SALUTE_COLOR_SETS,
  THEME_PREFERENCES,
  type TaskTemplate,
  DAY_TEMPLATE_NAME_MAX,
  type DayTemplate,
  type DayTemplateTask,
  type TeamData,
  type TeamDayTask,
  type TeamMember,
} from './team';
import {
  DEFAULT_CLEAN_DAYS,
  DEFAULT_SALUTE_TEXT,
  emptyStockData,
  ROOM_COLORS,
  ROOM_NOTE_MAX,
  SALUTE_TEXT_MAX,
  STOCK_CARDS,
  type AppSettings,
  type Cleaning,
  type DayRecord,
  type Room,
  type RoomNote,
  type RoomStatus,
  type StockCard,
  type StockData,
  type GuideData,
  type Task,
  type TaskGroup,
  type UnitStatus,
} from './types';

/** Request bodies. The server validates with these (validateBody); the client can reuse them. */

/**
 * The shape only: for stored data and backups, where one impossible date (saved before #159) must
 * not drop its neighbours. `normalizeStockData` removes those that would break the stock figures.
 */
const storedDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD');
/** Whether the day exists (not 2026-11-31; years below 1000 don't). */
const isCalendarDate = (date: string) => formatDate(parseDateLocal(date)) === date;
/** A date in a request: an existing day, YYYY-MM-DD. */
export const dateSchema = storedDate.refine(isCalendarDate, 'No such date');
/** Text limits; the client's fields stop at them */
export const NAME_MAX = 100;
export const TASK_TEXT_MAX = 5000;
export const SHIFT_NOTE_MAX = 5000;
const name = z.string().trim().max(NAME_MAX);
/** A quantity: 0 or more. null clears the value. */
const qty = z.number().finite().min(0);
const nullableQty = qty.nullable();

export const nameSchema = z.object({ name });
/**
 * The UI language of a rename (only that language's version changes) or a create (the new name is
 * also stored as that version). Missing = the base name only.
 */
const lang = z.enum(NAME_LANGS).optional();
export type NameInput = z.infer<typeof nameSchema>;

/** A new stock item; `lang`: the UI language it is created in (also stored as that version). */
export const itemCreateSchema = z.object({ name, lang });
export type ItemCreateInput = z.infer<typeof itemCreateSchema>;

export const itemPatchSchema = z.object({
  name: name.optional(),
  lang,
  /** Only the groups given are changed; null removes the group from the item. */
  multipliers: z.record(z.string(), nullableQty).optional(),
});
export type ItemPatchInput = z.infer<typeof itemPatchSchema>;

export const recordPatchSchema = z.object({
  c: z.number().finite().nullable().optional(),
  i: z.number().finite().nullable().optional(),
  m: z.number().finite().nullable().optional(),
  mc: z.number().finite().nullable().optional(),
});
export type RecordPatchInput = z.infer<typeof recordPatchSchema>;

export const departuresSchema = z.object({ d: nullableQty });
export type DeparturesInput = z.infer<typeof departuresSchema>;

export const countSchema = z.object({ value: nullableQty });
export type CountInput = z.infer<typeof countSchema>;

const description = z.string().max(TASK_TEXT_MAX);

/** `from`: the day the change applies from (earlier days keep the list as it was). */
export const taskCreateSchema = z.object({
  name,
  description: description.default(''),
  from: dateSchema,
  /** The group to list it in (missing = the first group). */
  group: z.string().optional(),
});
export type TaskCreateInput = z.infer<typeof taskCreateSchema>;

export const taskPatchSchema = z.object({
  name: name.optional(),
  description: description.optional(),
  from: dateSchema,
});
export type TaskPatchInput = z.infer<typeof taskPatchSchema>;

/**
 * The task ids in their new order (ids not listed keep their place at the end). `move` also puts
 * one task into another group (a drag across group cards).
 */
export const taskOrderSchema = z.object({
  ids: z.array(z.string()),
  move: z.object({ id: z.string(), group: z.string() }).optional(),
});
export type TaskOrderInput = z.infer<typeof taskOrderSchema>;

/** The checklist group ids in their new order (ids not listed keep their place at the end). */
export const taskGroupOrderSchema = z.object({ ids: z.array(z.string()) });
export type TaskGroupOrderInput = z.infer<typeof taskGroupOrderSchema>;

/** The Stock page's cards in their new order (cards not listed follow in the default order). */
export const stockCardOrderSchema = z.object({ order: z.array(z.enum(STOCK_CARDS)) });
export type StockCardOrderInput = z.infer<typeof stockCardOrderSchema>;

const days = z.number().int().min(0).max(3650);

/** `settings.teamLevels`: percent of the possible points for silver and gold. */
export const teamLevelsSchema = z
  .object({ silver: z.number().int().min(1).max(100), gold: z.number().int().min(1).max(100) })
  .refine((l) => l.silver < l.gold, { message: 'Silver must be below gold', path: ['silver'] });
export type TeamLevelsInput = z.infer<typeof teamLevelsSchema>;

/**
 * A partial update of the app settings. '' (or only spaces) resets a text to its default. The
 * cleaning thresholds must keep 0 <= green < yellow; when only one is sent, the server checks the
 * pair against the stored other one (`cleanThresholds`).
 */
export const settingsPatchSchema = z
  .object({
    saluteText: z.string().trim().max(SALUTE_TEXT_MAX).optional(),
    cleanGreenDays: days.optional(),
    cleanYellowDays: days.optional(),
    /** The whole matrix for both staff roles (the defaults = reset). */
    rolePermissions: rolePermissionsSchema.optional(),
    /** Silver and gold thresholds (the defaults = reset). */
    teamLevels: teamLevelsSchema.optional(),
  })
  .refine(
    (s) =>
      s.cleanGreenDays === undefined ||
      s.cleanYellowDays === undefined ||
      s.cleanGreenDays < s.cleanYellowDays,
    { message: 'Green days must be less than yellow days', path: ['cleanGreenDays'] },
  );
export type SettingsPatchInput = z.infer<typeof settingsPatchSchema>;

/** `item`: tick one checklist line of the task's instructions instead of the task. */
export const checkSchema = z.object({
  done: z.boolean(),
  item: z
    .string()
    .regex(/^[a-z0-9]{1,16}$/)
    .optional(),
});
export type CheckInput = z.infer<typeof checkSchema>;

/** '' clears the note. */
export const noteSchema = z.object({ text: z.string().max(SHIFT_NOTE_MAX) });
export type NoteInput = z.infer<typeof noteSchema>;

// ---- Rooms ----

const roomNumber = z.string().trim().min(1).max(20);
/** The room note; '' clears it. */
const roomNote = z.string().trim().max(ROOM_NOTE_MAX);
/** A person's name in the "who" dialog. */
const who = z.string().trim().min(1).max(100);

/** `type`: a room type id ('' or missing = none). */
export const roomCreateSchema = z.object({
  number: roomNumber,
  type: z.string().max(100).optional(),
  note: roomNote.optional(),
});
export type RoomCreateInput = z.infer<typeof roomCreateSchema>;

/** Only the fields given change; `type: ''` and `note: ''` clear them. */
export const roomPatchSchema = z.object({
  number: roomNumber.optional(),
  type: z.string().max(100).optional(),
  note: roomNote.optional(),
});
export type RoomPatchInput = z.infer<typeof roomPatchSchema>;

/**
 * Room types, units and unit groups: create and rename use `nameSchema`-like bodies with a
 * non-blank name. `lang`: the UI language (a create also stores that version, `createdName`).
 */
export const roomNameSchema = z.object({ name: name.pipe(z.string().min(1)), lang });
export type RoomNameInput = z.infer<typeof roomNameSchema>;

export const roomStatusCreateSchema = z.object({
  name: name.pipe(z.string().min(1)),
  color: z.enum(ROOM_COLORS),
  lang,
});
export type RoomStatusCreateInput = z.infer<typeof roomStatusCreateSchema>;

export const roomStatusPatchSchema = roomStatusCreateSchema.partial();
export type RoomStatusPatchInput = z.infer<typeof roomStatusPatchSchema>;

/** A new room unit, in `group` (missing or unknown: the first group, see `roomUnits.create`). */
export const roomUnitCreateSchema = roomNameSchema.extend({ group: z.string().min(1).optional() });
export type RoomUnitCreateInput = z.infer<typeof roomUnitCreateSchema>;

/**
 * The unit ids in their new order (ids not listed keep their place at the end); `move` also puts
 * that unit into another group (`moveUnitTo`).
 */
export const unitOrderSchema = z.object({
  ids: z.array(z.string()),
  move: z.object({ id: z.string(), group: z.string() }).optional(),
});
export type UnitOrderInput = z.infer<typeof unitOrderSchema>;

/** Units, statuses or room types in their new order (ids not listed keep their place at the end). */
export const idOrderSchema = z.object({ ids: z.array(z.string()) });
export type IdOrderInput = z.infer<typeof idOrderSchema>;

/** A unit's new status, who set it and an optional note. */
export const unitStatusSchema = z.object({
  status: z.string().min(1).max(100),
  by: who,
  note: roomNote.optional(),
});
export type UnitStatusInput = z.infer<typeof unitStatusSchema>;

/** A general cleaning: the local day (`formatDate`), the cleaner's name and an optional note. */
export const cleaningSchema = z.object({ date: dateSchema, by: who, note: roomNote.optional() });
export type CleaningInput = z.infer<typeof cleaningSchema>;

/** A room note added without a cleaning (dated today by the server). */
export const roomNoteCreateSchema = z.object({ by: who, text: roomNote.pipe(z.string().min(1)) });
export type RoomNoteCreateInput = z.infer<typeof roomNoteCreateSchema>;

/** The admin's edit of a room note (never blank: an empty note is deleted instead). */
export const roomNotePatchSchema = z.object({ text: roomNote.pipe(z.string().min(1)) });
export type RoomNotePatchInput = z.infer<typeof roomNotePatchSchema>;

// ---- Team ----

const memberName = z.string().trim().min(1).max(40);

/** A new member (housekeeper profile) with their own PIN. */
export const memberCreateSchema = z.object({ name: memberName, pin: pinSchema });
export type MemberCreateInput = z.infer<typeof memberCreateSchema>;

/** A member's fireworks; empty text / `theme` / `off: false` (or `{}`) mean the defaults. */
export const memberSaluteSchema = z.object({
  text: z.string().trim().max(SALUTE_TEXT_MAX).optional(),
  colors: z.enum(SALUTE_COLOR_SETS).optional(),
  off: z.boolean().optional(),
});
export type MemberSaluteInput = z.infer<typeof memberSaluteSchema>;

/** `PUT /me/look`: the member's own colours and language; a missing field keeps its value. */
export const memberLookSchema = z.object({
  palette: z.enum(PALETTES).optional(),
  theme: z.enum(THEME_PREFERENCES).optional(),
  lang: z.enum(NAME_LANGS).optional(),
});
export type MemberLookInput = z.infer<typeof memberLookSchema>;

export const memberPatchSchema = z.object({
  name: memberName.optional(),
  archived: z.boolean().optional(),
  salute: memberSaluteSchema.optional(),
  /** #054: the board colour; null = none. */
  color: z.enum(ROOM_COLORS).nullable().optional(),
});
export type MemberPatchInput = z.infer<typeof memberPatchSchema>;

/** A member's new personal PIN. */
export const memberPinSchema = z.object({ pin: pinSchema });
export type MemberPinInput = z.infer<typeof memberPinSchema>;

/** A library task. Points are suggested by `suggestPoints`, the admin may override them. */
export const templateSchema = z.object({
  title: z.string().trim().min(1).max(80),
  description: z.string().trim().max(300).default(''),
  minutes: z.number().int().min(1).max(600),
  points: z.number().int().min(0).max(10000),
  special: z.boolean().optional(),
  /** One per card (never merged into ×n). */
  single: z.boolean().optional(),
  /** #053: the colour of its board cards. */
  color: z.enum(ROOM_COLORS).optional(),
  /** #068: tracked "last done", due every N days. */
  everyDays: z.number().int().min(1).max(365).optional(),
  /** A `GuideTopic` id its My day card links to. */
  guideTopicId: z.string().min(1).max(100).optional(),
  /** #055: the UI language: a create stores that version too, a patch changes only it. */
  lang,
});
export type TemplateInput = z.infer<typeof templateSchema>;

export const templatePatchSchema = templateSchema.partial().extend({
  description: z.string().trim().max(300).optional(),
  /** null = no colour. */
  color: z.enum(ROOM_COLORS).nullable().optional(),
  /** null = not tracked. */
  everyDays: z.number().int().min(1).max(365).nullable().optional(),
  /** null = remove the guide link. */
  guideTopicId: z.string().min(1).max(100).nullable().optional(),
});
export type TemplatePatchInput = z.infer<typeof templatePatchSchema>;

const listIndex = z.number().int().min(0).optional();

/** Copies a library task into a day (the pool, or straight to a member). */
export const dayTaskCreateSchema = z.object({
  templateId: z.string().min(1),
  memberId: z.string().min(1).optional(),
  index: listIndex,
  /** Identical copies placed one after another; given → the reply is an array. */
  count: z.number().int().min(1).max(20).optional(),
});
export type DayTaskCreateInput = z.infer<typeof dayTaskCreateSchema>;

/** Moves a day task to a member, or back to the pool (null). */
export const dayTaskMoveSchema = z.object({
  memberId: z.string().min(1).nullable(),
  index: listIndex,
});
export type DayTaskMoveInput = z.infer<typeof dayTaskMoveSchema>;

/** Sets (or clears: null) a cleaning task's room. */
export const dayTaskRoomSchema = z
  .object({ roomId: z.string().min(1).max(100).nullable() })
  .strict();
export type DayTaskRoomInput = z.infer<typeof dayTaskRoomSchema>;

/** The time of every copy on one card (ids), in minutes; points follow proportionally. */
export const dayTaskMinutesSchema = z
  .object({
    ids: z.array(z.string().min(1).max(100)).min(1).max(50),
    minutes: z.number().int().min(1).max(600),
  })
  .strict();
export type DayTaskMinutesInput = z.infer<typeof dayTaskMinutesSchema>;

/** #065: a Day template's name (trimmed; unique case-insensitive, checked by the server). */
const dayTemplateName = z.string().trim().min(1).max(DAY_TEMPLATE_NAME_MAX);

/** `POST /team/day-templates`: save `date`'s tasks as a new template. */
export const dayTemplateCreateSchema = z
  .object({ name: dayTemplateName, date: dateSchema })
  .strict();
export type DayTemplateCreateInput = z.infer<typeof dayTemplateCreateSchema>;

/** `PATCH /team/day-templates/:id`: rename and/or overwrite its tasks with `fromDate`'s. */
export const dayTemplatePatchSchema = z
  .object({ name: dayTemplateName.optional(), fromDate: dateSchema.optional() })
  .strict();
export type DayTemplatePatchInput = z.infer<typeof dayTemplatePatchSchema>;

/** `POST /team/days/:date/apply-template`. */
export const dayTemplateApplySchema = z.object({ templateId: z.string().min(1).max(100) }).strict();
export type DayTemplateApplyInput = z.infer<typeof dayTemplateApplySchema>;

/** PATCH of a day task: its room, or a move. */
export const dayTaskPatchSchema = z.union([dayTaskRoomSchema, dayTaskMoveSchema]);
export type DayTaskPatchInput = z.infer<typeof dayTaskPatchSchema>;

/** A note a member adds to their done cleaning task's room. */
export const taskNoteSchema = z.object({ text: z.string().trim().min(1).max(ROOM_NOTE_MAX) });
export type TaskNoteInput = z.infer<typeof taskNoteSchema>;

export const doneSchema = z.object({ done: z.boolean() });
export type DoneInput = z.infer<typeof doneSchema>;

/** Scheduled hours on one day, in quarter hours; 0 = off. */
export const scheduleSchema = z.object({
  hours: z
    .number()
    .min(0)
    .max(24)
    .refine((h) => Number.isInteger(h * 4), 'Use quarter hours'),
});
export type ScheduleInput = z.infer<typeof scheduleSchema>;

/**
 * Drops the entries of an array that don't parse, instead of failing the whole backup. A value that
 * isn't a list fails it (#178): callers add `.default([])` where the key may be absent.
 */
const lenientList = <T>(item: z.ZodType<T>) =>
  z.array(z.unknown()).transform((list) =>
    list.flatMap((x) => {
      const r = item.safeParse(x);
      return r.success ? [r.data] : [];
    }),
  );
const special = z.literal(true).optional().catch(undefined);
const taskFields = {
  id: z.string().min(1),
  title: z.string().catch(''),
  description: z.string().catch(''),
  minutes: z.number().finite().min(0).catch(0),
  points: z.number().finite().min(0).catch(0),
  special,
  single: special,
  kind: z.literal('cleaning').optional().catch(undefined),
};
const teamMember: z.ZodType<TeamMember> = z.object({
  id: z.string().min(1),
  name: z.string().catch(''),
  archived: z.literal(true).optional().catch(undefined),
  salute: z
    .object({
      text: z.string().max(SALUTE_TEXT_MAX).optional().catch(undefined),
      colors: z.enum(SALUTE_COLOR_SETS).optional().catch(undefined),
      off: z.literal(true).optional().catch(undefined),
    })
    .optional()
    .catch(undefined),
  look: z
    .object({
      palette: z.enum(PALETTES).optional().catch(undefined),
      theme: z.enum(THEME_PREFERENCES).optional().catch(undefined),
      lang: z.enum(NAME_LANGS).optional().catch(undefined),
    })
    .optional()
    .catch(undefined),
  color: z.enum(ROOM_COLORS).optional().catch(undefined),
});
const taskNameVersion = z.string().optional().catch(undefined);
const taskVersions = z
  .object({ en: taskNameVersion, et: taskNameVersion, ru: taskNameVersion } satisfies Record<
    NameLang,
    unknown
  >)
  .optional()
  .catch(undefined);
const taskTemplate: z.ZodType<TaskTemplate> = z.object({
  ...taskFields,
  color: z.enum(ROOM_COLORS).optional().catch(undefined),
  titles: taskVersions,
  descriptions: taskVersions,
  everyDays: z.number().int().min(1).max(365).optional().catch(undefined),
  guideTopicId: z.string().min(1).optional().catch(undefined),
});
const dayTask: z.ZodType<TeamDayTask> = z.object({
  ...taskFields,
  templateId: z.string().optional().catch(undefined),
  memberId: z.string().optional().catch(undefined),
  doneAt: z.string().optional().catch(undefined),
  roomId: z.string().min(1).optional().catch(undefined),
});

/**
 * The team part of a backup: lenient like the settings part (bad entries are dropped). Old
 * `plans`/`daysFilled` (#048) are stripped like any unknown key.
 */
const { id: _taskId, ...dayTemplateTaskFields } = taskFields;
const dayTemplate: z.ZodType<DayTemplate> = z.object({
  id: z.string().min(1),
  name: z.string().catch(''),
  tasks: lenientList(
    z.object({
      ...dayTemplateTaskFields,
      templateId: z.string().optional().catch(undefined),
    }) as z.ZodType<DayTemplateTask>,
  ).default([]),
});

export const teamSchema: z.ZodType<TeamData> = z.object({
  members: lenientList(teamMember).default([]),
  templates: lenientList(taskTemplate).default([]),
  days: z.record(storedDate, lenientList(dayTask)).default({}),
  schedule: z.record(z.string(), z.record(storedDate, z.number().finite())).default({}),
  // #065 (added later: missing = none)
  dayTemplates: lenientList(dayTemplate).optional(),
  dayTemplateOf: z.record(storedDate, z.string().min(1)).optional(),
});

// ---- Guides ----

const guideTitle = z.string().trim().min(1).max(GUIDE_TITLE_MAX);

/** Per-language versions of a guide text (like a library task's `titles`). */
const languageVersions = (max: number) =>
  z
    .object({
      en: z.string().trim().max(max).optional(),
      et: z.string().trim().max(max).optional(),
      ru: z.string().trim().max(max).optional(),
    })
    .optional();

export const guidePhotoSchema = z.object({
  imageId: z.string().min(1).max(100),
  caption: z.string().trim().max(GUIDE_CAPTION_MAX).default(''),
  captions: languageVersions(GUIDE_CAPTION_MAX),
  w: z.number().int().min(1).max(20000),
  h: z.number().int().min(1).max(20000),
  /** ✅ (`do`) / ❌ (`dont`) example badge. */
  tone: z.enum(['do', 'dont']).optional(),
});
export type GuidePhotoInput = z.infer<typeof guidePhotoSchema>;

export const guidePointSchema = z.object({
  id: z.string().regex(/^[a-z0-9]{1,16}$/),
  text: z.string().trim().max(GUIDE_POINT_TEXT_MAX).default(''),
  texts: languageVersions(GUIDE_POINT_TEXT_MAX),
});
export type GuidePointInput = z.infer<typeof guidePointSchema>;

/** A new guide; `lang`: the UI language it is created in (also stored as that version). */
export const guideCreateSchema = z.object({ title: guideTitle, lang });
export type GuideCreateInput = z.infer<typeof guideCreateSchema>;

export const guidePatchSchema = z.object({ title: guideTitle.optional(), lang });
export type GuidePatchInput = z.infer<typeof guidePatchSchema>;

export const topicCreateSchema = z.object({
  title: guideTitle,
  text: z.string().max(GUIDE_TOPIC_TEXT_MAX).default(''),
  lang,
});
export type TopicCreateInput = z.infer<typeof topicCreateSchema>;

/**
 * A topic's content: only the fields given change (`photos: []` empties the album,
 * `checklist: []` removes it). `lang`: the UI language the texts are edited in; `minor`: save
 * without setting `revisedAt` (a small fix, readers keep their read mark).
 */
export const topicPatchSchema = z.object({
  title: guideTitle.optional(),
  text: z.string().max(GUIDE_TOPIC_TEXT_MAX).optional(),
  photos: z.array(guidePhotoSchema).max(GUIDE_PHOTOS_MAX).optional(),
  checklist: z.array(guidePointSchema).max(GUIDE_POINTS_MAX).optional(),
  lang,
  minor: z.boolean().optional(),
});
export type TopicPatchInput = z.infer<typeof topicPatchSchema>;

/** A resized guide photo and its thumbnail as base64 (the server checks format and the 8 MB cap). */
export const guideImageSchema = z.object({
  full: z.string().min(1),
  thumb: z.string().min(1),
  w: z.number().int().min(1).max(20000),
  h: z.number().int().min(1).max(20000),
});
export type GuideImageCreateInput = z.infer<typeof guideImageSchema>;

// ---- Backups ----

/** Old backups stored blank inputs as '' (and numbers as strings): read those as "not entered". */
const looseNumber = z.preprocess(
  (v) => (v === '' || v === undefined ? null : typeof v === 'string' ? Number(v) : v),
  z.number().finite().nullable(),
);

const idName = z.object({ id: z.string().min(1), name: z.string().catch('') });
/** Per-language name versions (added later: older backups don't have them). */
const nameVersion = z.string().optional().catch(undefined);
const names = z
  .object({ en: nameVersion, et: nameVersion, ru: nameVersion } satisfies Record<NameLang, unknown>)
  .optional()
  .catch(undefined);
const localized = idName.extend({ names });

/** Guide backup: text only (photos stay in the DB file); lenient like the team part. */
const guideBackupPhoto = z.object({
  imageId: z.string().min(1),
  caption: z.string().catch(''),
  captions: names,
  w: z.number().finite().min(0).catch(0),
  h: z.number().finite().min(0).catch(0),
  tone: z.enum(['do', 'dont']).optional().catch(undefined),
});
const guideBackupPoint = z.object({
  id: z.string().min(1),
  text: z.string().catch(''),
  texts: names,
});
const guideBackupTopic = z.object({
  id: z.string().min(1),
  guideId: z.string().min(1),
  title: z.string().catch(''),
  titles: names,
  text: z.string().catch('').default(''),
  texts: names,
  photos: lenientList(guideBackupPhoto).default([]),
  checklist: lenientList(guideBackupPoint).optional(),
  revisedAt: z.string().catch(''),
  pos: z.number().finite().catch(0),
});
const guidesBackupSchema = z
  .object({
    guides: lenientList(
      z.object({
        id: z.string().min(1),
        title: z.string().catch(''),
        titles: names,
        pos: z.number().finite().catch(0),
      }),
    ).default([]),
    topics: lenientList(guideBackupTopic).default([]),
  })
  .transform(normalizeGuides);

/**
 * A backup file (also the format of data/db.json). Unknown fields are dropped, blanks pruned.
 * `.default` is only for an absent section: a damaged one fails the whole file, never empties (#178).
 */
export const backupSchema = z
  .object({
    items: z.array(
      localized.extend({ multipliers: z.record(z.string(), looseNumber).default({}) }),
    ),
    groups: z.array(idName).default([]),
    locations: z.array(idName).default([]),
    records: z
      .record(
        z.string(),
        z.record(
          z.string(),
          z.object({ c: looseNumber, i: looseNumber, m: looseNumber, mc: looseNumber }).partial(),
        ),
      )
      .default({}),
    groupRecords: z
      .record(z.string(), z.record(z.string(), z.object({ d: looseNumber }).partial()))
      .default({}),
    counts: z
      .record(z.string(), z.record(z.string(), z.record(z.string(), looseNumber)))
      .default({}),
    tasks: z
      .array(
        idName.extend({
          description: z.string().catch('').default(''),
          added: storedDate.optional().catch(undefined),
          removed: storedDate.optional().catch(undefined),
          earlier: z
            .array(
              z.object({
                name: z.string().catch(''),
                description: z.string().catch(''),
                until: storedDate,
              }),
            )
            .optional(),
          group: z.string().optional().catch(undefined),
        }),
      )
      .default([]),
    taskGroups: z.array(idName).default([]),
    checks: z.record(z.string(), z.record(z.string(), z.string())).default({}),
    notes: z.record(z.string(), z.string()).default({}),
    stockCards: lenientList(z.enum(STOCK_CARDS)).default([]),
    settings: z
      .object({
        saluteText: z.string().max(SALUTE_TEXT_MAX).optional().catch(undefined),
        cleanGreenDays: days.optional().catch(undefined),
        cleanYellowDays: days.optional().catch(undefined),
        rolePermissions: backupRolePermissionsSchema.optional(),
        teamLevels: teamLevelsSchema.optional(),
      })
      .default({}),
    // Rooms (added later: older backups don't have them)
    rooms: z
      .array(
        z.object({
          id: z.string().min(1),
          number: z.string().catch(''),
          type: z.string().optional().catch(undefined),
          note: z.string().optional().catch(undefined),
        }),
      )
      .default([]),
    roomTypes: z.array(localized).default([]),
    roomUnits: z
      .array(localized.extend({ group: z.string().optional().catch(undefined) }))
      .default([]),
    roomUnitGroups: z.array(localized).default([]),
    roomStatuses: z
      .array(localized.extend({ color: z.enum(ROOM_COLORS).catch('grey') }))
      .default([]),
    unitStatus: z
      .record(
        z.string(),
        z.record(
          z.string(),
          z.object({
            status: z.string(),
            by: z.string().catch(''),
            at: z.string().catch(''),
            note: z.string().optional().catch(undefined),
          }),
        ),
      )
      .default({}),
    cleanings: z
      .record(z.string(), z.array(z.object({ date: storedDate, by: z.string().catch('') })))
      .default({}),
    roomNotes: z
      .record(
        z.string(),
        z.array(
          z.object({
            id: z.string().min(1),
            date: storedDate,
            by: z.string().catch(''),
            text: z.string().catch(''),
          }),
        ),
      )
      .default({}),
    // Team (added later: a backup without it leaves the stored team as it is)
    team: teamSchema.optional(),
    // Guides (text only; added later: a backup without them keeps the stored guides)
    guides: guidesBackupSchema.optional(),
  })
  .transform((raw, ctx) => {
    const { guides, ...rest } = raw;
    const data = normalizeStockData(rest);
    // The database's unique keys: restoring a repeat would fail half way (#179)
    if (hasRepeats(data, guides)) {
      ctx.addIssue({ code: 'custom', message: 'An id is listed twice' });
      return z.NEVER;
    }
    return { ...data, ...(guides && { guides }) };
  });

export type BackupInput = z.input<typeof backupSchema>;

/** Whether a list that must be unique (ids, room numbers) has the same value twice. */
function hasRepeats(data: StockData, guides?: GuideData) {
  const { team } = data;
  const lists: { id: string }[][] = [
    data.items,
    data.groups,
    data.locations,
    data.tasks,
    data.taskGroups,
    data.rooms,
    data.roomTypes,
    data.roomUnits,
    data.roomUnitGroups,
    data.roomStatuses,
    Object.values(data.roomNotes).flat(),
    team?.members ?? [],
    team?.templates ?? [],
    Object.values(team?.days ?? {}).flat(),
    team?.dayTemplates ?? [],
    guides?.guides ?? [],
    guides?.topics ?? [],
  ];
  return [...lists.map((list) => list.map((x) => x.id)), data.rooms.map((r) => r.number)].some(
    (values) => new Set(values).size !== values.length,
  );
}

type Loose<T> = { [K in keyof T]?: T[K] | null };

/** Drops empty values and records, so stored data only contains what was really entered. */
export function normalizeStockData(raw: {
  items: {
    id: string;
    name: string;
    names?: LocalizedNames;
    multipliers: Record<string, number | null>;
  }[];
  groups: { id: string; name: string }[];
  locations: { id: string; name: string }[];
  records: Record<string, Record<string, Loose<DayRecord>>>;
  groupRecords: Record<string, Record<string, { d?: number | null }>>;
  counts: Record<string, Record<string, Record<string, number | null>>>;
  tasks?: Task[];
  taskGroups?: TaskGroup[];
  checks?: Record<string, Record<string, string>>;
  notes?: Record<string, string>;
  stockCards?: StockCard[];
  settings?: AppSettings;
  rooms?: Room[];
  roomTypes?: { id: string; name: string; names?: LocalizedNames }[];
  roomUnits?: { id: string; name: string; names?: LocalizedNames; group?: string }[];
  roomUnitGroups?: { id: string; name: string; names?: LocalizedNames }[];
  roomStatuses?: RoomStatus[];
  unitStatus?: Record<string, Record<string, UnitStatus>>;
  cleanings?: Record<string, Cleaning[]>;
  roomNotes?: Record<string, RoomNote[]>;
  team?: TeamData;
}): StockData {
  const out = emptyStockData();
  out.items = raw.items.map((i) => ({
    id: i.id,
    name: i.name,
    ...withNames(i),
    multipliers: Object.fromEntries(
      Object.entries(i.multipliers).filter((e): e is [string, number] => e[1] != null && e[1] > 0),
    ),
  }));
  out.groups = raw.groups.map(({ id, name }) => ({ id, name }));
  out.locations = raw.locations.map(({ id, name }) => ({ id, name }));

  for (const [itemId, byDate] of Object.entries(raw.records)) {
    for (const [date, rec] of Object.entries(byDate)) {
      const clean = cleanRecord(rec);
      if (clean && isCalendarDate(date)) (out.records[itemId] ??= {})[date] = clean;
    }
  }
  for (const [groupId, byDate] of Object.entries(raw.groupRecords)) {
    for (const [date, rec] of Object.entries(byDate)) {
      if (rec.d != null && rec.d !== 0 && isCalendarDate(date))
        (out.groupRecords[groupId] ??= {})[date] = { d: rec.d };
    }
  }
  for (const [date, byLocation] of Object.entries(raw.counts)) {
    // An impossible day would pass for the latest count and zero the totals (#159)
    if (!isCalendarDate(date)) continue;
    for (const [locationId, byItem] of Object.entries(byLocation)) {
      for (const [itemId, value] of Object.entries(byItem)) {
        if (value != null) ((out.counts[date] ??= {})[locationId] ??= {})[itemId] = value;
      }
    }
  }
  // At least one group; a task's group is kept only when it exists
  out.taskGroups = taskGroupList(raw.taskGroups?.map(({ id, name }) => ({ id, name })));
  const groupIds = new Set(out.taskGroups.map((g) => g.id));
  out.tasks = (raw.tasks ?? []).map(
    ({ id, name, description, added, removed, earlier, group }) => ({
      id,
      name,
      description,
      ...(added && { added }),
      ...(removed && { removed }),
      ...(earlier?.length && {
        earlier: earlier.map((w) => ({ name: w.name, description: w.description, until: w.until })),
      }),
      ...(group && groupIds.has(group) && { group }),
    }),
  );
  for (const [date, byTask] of Object.entries(raw.checks ?? {})) {
    if (Object.keys(byTask).length) out.checks[date] = { ...byTask };
  }
  for (const [date, text] of Object.entries(raw.notes ?? {})) {
    if (text.trim()) out.notes[date] = text;
  }
  out.stockCards = [...new Set(raw.stockCards ?? [])];
  const saluteText = raw.settings?.saluteText?.trim();
  if (saluteText && saluteText !== DEFAULT_SALUTE_TEXT) out.settings.saluteText = saluteText;
  const { cleanGreenDays: green, cleanYellowDays: yellow } = raw.settings ?? {};
  if (green === undefined || yellow === undefined || green < yellow) {
    if (green !== undefined && green !== DEFAULT_CLEAN_DAYS.green)
      out.settings.cleanGreenDays = green;
    if (yellow !== undefined && yellow !== DEFAULT_CLEAN_DAYS.yellow)
      out.settings.cleanYellowDays = yellow;
  }
  const perms = raw.settings?.rolePermissions;
  if (perms) {
    const parsed = rolePermissionsSchema.safeParse(
      Object.fromEntries(STAFF_ROLES.map((r) => [r, perms[r] ?? []])),
    );
    if (parsed.success && !isDefaultRolePermissions(parsed.data))
      out.settings.rolePermissions = parsed.data;
  }
  const levels = teamLevelsSchema.safeParse(raw.settings?.teamLevels);
  if (levels.success && !isDefaultTeamLevels(levels.data)) out.settings.teamLevels = levels.data;
  normalizeRooms(raw, out);
  if (raw.team) out.team = normalizeTeam(raw.team);
  return out;
}

/** `{ names }` when the entity has real per-language versions, else nothing. */
const withNames = (e: { name: string; names?: LocalizedNames }) => {
  const n = cleanNames(e.names);
  return n ? { names: n } : {};
};

/** Rooms: blank notes dropped, references to unknown types/rooms/units/statuses dropped, no empty maps. */
function normalizeRooms(raw: Parameters<typeof normalizeStockData>[0], out: StockData) {
  out.roomTypes = (raw.roomTypes ?? []).map((t) => ({ id: t.id, name: t.name, ...withNames(t) }));
  // Every unit gets a known group: without one (old backups) the default group, created for them
  const groups = (raw.roomUnitGroups ?? []).map((g) => ({
    id: g.id,
    name: g.name,
    ...withNames(g),
  }));
  out.roomUnitGroups = unitGroupList({ roomUnits: raw.roomUnits ?? [], roomUnitGroups: groups });
  out.roomUnits = (raw.roomUnits ?? []).map((u) => ({
    id: u.id,
    name: u.name,
    ...withNames(u),
    group: unitGroupOf(u, out.roomUnitGroups),
  }));
  out.roomStatuses = (raw.roomStatuses ?? []).map((s) => ({
    id: s.id,
    name: s.name,
    color: s.color,
    ...withNames(s),
  }));
  const typeIds = new Set(out.roomTypes.map((t) => t.id));
  out.rooms = (raw.rooms ?? []).map(({ id, number, type, note }) => ({
    id,
    number,
    ...(type && typeIds.has(type) && { type }),
    ...(note?.trim() && { note: note.trim() }),
  }));

  const roomIds = new Set(out.rooms.map((r) => r.id));
  const unitIds = new Set(out.roomUnits.map((u) => u.id));
  const statusIds = new Set(roomStatusList(out).map((s) => s.id));
  for (const [roomId, byUnit] of Object.entries(raw.unitStatus ?? {})) {
    if (!roomIds.has(roomId)) continue;
    for (const [unitId, { status, by, at, note }] of Object.entries(byUnit)) {
      if (!unitIds.has(unitId) || !statusIds.has(status)) continue;
      (out.unitStatus[roomId] ??= {})[unitId] = {
        status,
        by,
        at,
        ...(note?.trim() && { note: note.trim() }),
      };
    }
  }
  for (const [roomId, list] of Object.entries(raw.cleanings ?? {})) {
    if (!roomIds.has(roomId) || !list.length) continue;
    out.cleanings[roomId] = list
      .map(({ date, by }) => ({ date, by }))
      .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  }
  for (const [roomId, list] of Object.entries(raw.roomNotes ?? {})) {
    if (!roomIds.has(roomId)) continue;
    const kept = list
      .map(({ id, date, by, text }) => ({ id, date, by, text: text.trim() }))
      .filter((n) => n.text)
      .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
    if (kept.length) out.roomNotes[roomId] = kept;
  }
}

/**
 * Deletes checklist ticks and notes dated before `minDate`, and task history no page shows any more.
 * Returns true if anything was removed.
 */
export function pruneChecklist(data: StockData, minDate: string): boolean {
  let changed = pruneTasks(data, minDate);
  for (const byDate of [data.checks, data.notes]) {
    for (const date of Object.keys(byDate)) {
      if (date < minDate) {
        delete byDate[date];
        changed = true;
      }
    }
  }
  return changed;
}

/** The record without null fields, or null when nothing is left. */
export function cleanRecord(rec: Loose<DayRecord>): DayRecord | null {
  const out: DayRecord = {};
  for (const key of ['c', 'i', 'm', 'mc'] as const) {
    const v = rec[key];
    if (v != null) out[key] = v;
  }
  return Object.keys(out).length ? out : null;
}
