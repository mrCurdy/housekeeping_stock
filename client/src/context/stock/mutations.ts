import type {
  DayTemplate,
  Group,
  Item,
  ItemPatchInput,
  Location,
  MemberSalute,
  RecordPatchInput,
  Room,
  RoomColor,
  RoomCreateInput,
  RoomPatchInput,
  RoomStatus,
  RoomStatusPatchInput,
  RoomType,
  RoomUnit,
  RoomUnitGroup,
  SettingsPatchInput,
  StockCard,
  Task,
  TaskGroup,
  TaskPatchInput,
  TaskTemplate,
  TeamMember,
  TemplateInput,
  TemplatePatchInput,
  UnitStatusInput,
} from '@app/shared';
import { useMemo } from 'react';
import { checklistMutations } from './checklist';
import { dailyMutations } from './daily';
import { roomMutations } from './rooms';
import { roomSetupMutations } from './roomSetup';
import { settingsMutations } from './settings';
import { setupMutations } from './setup';
import type { Deps } from './shared';
import { teamMutations } from './team';

export { editData } from './shared';
export type { DataKey, Edit, Send } from './shared';

export interface StockMutations {
  addItem(name: string): Promise<Item | undefined>;
  updateItem(id: string, patch: ItemPatchInput): void;
  removeItem(id: string): void;
  addGroup(name: string): Promise<Group | undefined>;
  renameGroup(id: string, name: string): void;
  removeGroup(id: string): void;
  addLocation(name: string): Promise<Location | undefined>;
  renameLocation(id: string, name: string): void;
  removeLocation(id: string): void;

  patchRecord(itemId: string, date: string, patch: RecordPatchInput): void;
  setDepartures(groupId: string, date: string, d: number | null): void;
  /** Saves one room count. Throws on failure (the counting page shows its own error). */
  setCount(date: string, locationId: string, itemId: string, value: number | null): Promise<void>;
  /** Task changes apply from `from` onwards; the days before keep the list as it was. */
  addTask(
    name: string,
    description: string,
    from: string,
    group?: string,
  ): Promise<Task | undefined>;
  updateTask(id: string, patch: TaskPatchInput): void;
  removeTask(id: string, from: string): void;
  /** Moves a task into `group` (maybe its own), at place `to` among that group's tasks of `date`. */
  moveTask(id: string, group: string, to: number, date: string): void;
  /** The checklist's groups (cards). Deleting one moves its tasks to the group above. */
  addTaskGroup(name: string): Promise<TaskGroup | undefined>;
  renameTaskGroup(id: string, name: string): void;
  removeTaskGroup(id: string): void;
  moveTaskGroup(from: number, to: number): void;
  /** Ticks a task, or one checklist line of its instructions (`item`, its key). */
  setDone(date: string, taskId: string, done: boolean, item?: string): void;
  setNote(date: string, text: string): void;
  /** Saves the Stock page's card order (the same for everyone). */
  setStockCards(order: StockCard[]): void;
  /** Changes app-wide settings ('' resets one to its default). */
  updateSettings(patch: SettingsPatchInput): void;

  /** Room cards. `type: ''` / `note: ''` clear them. */
  addRoom(input: RoomCreateInput): Promise<Room | undefined>;
  updateRoom(id: string, patch: RoomPatchInput): void;
  removeRoom(id: string): void;
  /** Deletes the room's general cleaning history (admin); its notes stay. */
  clearCleanings(roomId: string): void;
  setUnitStatus(roomId: string, unitId: string, input: UnitStatusInput): void;
  /**
   * Records a general cleaning on `date` (default: the real local today, not the selected day).
   * An earlier day goes behind later cleanings, so it never replaces the latest one. A `note`
   * (blank = none) is saved with it, dated that day.
   */
  markCleaned(roomId: string, by: string, date?: string, note?: string): void;
  /** A note on its own, dated the real local today (blank = nothing sent). */
  addRoomNote(roomId: string, by: string, text: string): void;
  /** The admin's edit of a room note (blank text deletes it). */
  editRoomNote(roomId: string, id: string, text: string): void;
  removeRoomNote(roomId: string, id: string): void;
  /**
   * The rooms' master setup: units (in groups), types and statuses (each list but the units
   * reorders by `from` → `to`).
   */
  addRoomUnit(name: string, group: string): Promise<RoomUnit | undefined>;
  renameRoomUnit(id: string, name: string): void;
  removeRoomUnit(id: string): void;
  /** Puts unit `id` into `group` at place `to` among that group's units (`moveUnitTo`). */
  moveRoomUnit(id: string, group: string, to: number): void;
  addRoomUnitGroup(name: string): Promise<RoomUnitGroup | undefined>;
  renameRoomUnitGroup(id: string, name: string): void;
  /** False (nothing changes) while the group still has units. */
  removeRoomUnitGroup(id: string): boolean;
  moveRoomUnitGroup(from: number, to: number): void;
  addRoomType(name: string): Promise<RoomType | undefined>;
  renameRoomType(id: string, name: string): void;
  removeRoomType(id: string): void;
  moveRoomType(from: number, to: number): void;
  addRoomStatus(name: string, color: RoomColor): Promise<RoomStatus | undefined>;
  updateRoomStatus(id: string, patch: RoomStatusPatchInput): void;
  /** Its units go back to the first status. The last status is never removed. */
  removeRoomStatus(id: string): void;
  moveRoomStatus(from: number, to: number): void;

  /**
   * Team member profiles (admin). Adding and a new PIN wait for the server and throw on failure
   * (a taken PIN: 400 with `details.pinTakenBy`), so the form shows its own error. Removing waits
   * too and throws (409 while the member has task history); the rest are optimistic.
   */
  addMember(name: string, pin: string): Promise<TeamMember>;
  renameMember(id: string, name: string): void;
  setMemberArchived(id: string, archived: boolean): void;
  /** The member's 100 % fireworks; one with no real values clears them. */
  setMemberSalute(id: string, salute: MemberSalute): void;
  /** #054: the member's board colour (admin only); undefined = none. */
  setMemberColor(id: string, color: RoomColor | undefined): void;
  setMemberPin(id: string, pin: string): Promise<void>;
  removeMember(id: string): Promise<void>;
  moveMember(from: number, to: number): void;

  /**
   * The task library (admin). Adding waits for the server (it gives the id) and throws on failure,
   * so the dialog stays open; editing, removing and reordering are optimistic. Day tasks copied
   * from a template stay as they are.
   */
  addTemplate(input: TemplateInput): Promise<TaskTemplate>;
  editTemplate(id: string, patch: TemplatePatchInput): void;
  removeTemplate(id: string): void;
  moveTemplate(from: number, to: number): void;

  /** The schedule (admin): a member's hours on one day, optimistic; 0 = off (removed). */
  setHours(memberId: string, date: string, hours: number): void;

  /**
   * The planning board (admin). Adding a template's copy waits for the server (it gives the id);
   * moving (`memberId` null = back to the day pool, `index` = before that task of the target
   * list), ticking and removing are optimistic.
   */
  addDayTask(date: string, templateId: string, memberId?: string, index?: number): Promise<void>;
  /** `count` identical copies one after another (1 = the same request as `addDayTask`). */
  addDayTasks(
    date: string,
    templateId: string,
    count: number,
    memberId?: string,
    index?: number,
  ): Promise<void>;
  /** Copies the day's tasks to the next day (replacing its open ones); resolves to how many. */
  copyDayToNext(date: string): Promise<number | undefined>;
  /**
   * #065: saves `date`'s tasks as a named Day template (the day remembers it). Throws on a server
   * error (400 `details.nameTaken` = name in use) so the dialog can show it.
   */
  saveDayTemplate(name: string, date: string): Promise<DayTemplate>;
  /** Rename and/or overwrite its tasks with `fromDate`'s. Throws like `saveDayTemplate`. */
  editDayTemplate(id: string, patch: { name?: string; fromDate?: string }): Promise<DayTemplate>;
  /** Deletes it (days forget it) once the server has. */
  removeDayTemplate(id: string): Promise<void>;
  /** Replaces the day's open tasks with the template's (pool); resolves to whether it worked. */
  applyDayTemplate(date: string, id: string): Promise<boolean>;
  moveDayTask(date: string, id: string, memberId: string | null, index?: number): void;
  setDayTaskDone(date: string, id: string, done: boolean): void;
  /** A General cleaning card's room (null clears it). */
  setDayTaskRoom(date: string, id: string, roomId: string | null): void;
  /** A card's time: every copy in `ids` gets `minutes`, points scale with it. */
  setDayTaskMinutes(date: string, ids: string[], minutes: number): void;
  removeDayTask(date: string, id: string): void;
}

/**
 * Every change to the dataset, grouped by area. Each one updates the screen at once (`edit`, which
 * copies only the parts it names) and sends one small request (`send`).
 */
export function createMutations(deps: Deps): StockMutations {
  return {
    ...setupMutations(deps),
    ...dailyMutations(deps),
    ...checklistMutations(deps),
    ...settingsMutations(deps),
    ...roomMutations(deps),
    ...roomSetupMutations(deps),
    ...teamMutations(deps),
  };
}

/** `createMutations`, rebuilt only when one of its inputs changes. */
export function useMutations({ edit, send, data, lang }: Deps): StockMutations {
  return useMemo(() => createMutations({ edit, send, data, lang }), [edit, send, data, lang]);
}
