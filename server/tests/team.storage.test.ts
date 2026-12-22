import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  addDays,
  backupSchema,
  CLEANING_TEMPLATE_ID,
  cleaningTemplate,
  emptyStockData,
  formatDate,
  parseDateLocal,
  type StockData,
  type TeamData,
  type TeamDayTask,
} from '@app/shared';
import type { Db } from '../src/db';
import { createSqliteDb } from '../src/db/sqlite/index';

const TODAY = '2026-12-02';
const day = (n: number) => formatDate(addDays(parseDateLocal(TODAY), n));

describe('Team storage', () => {
  let dir: string;
  let clock = TODAY;
  const opened: Db[] = [];
  const open = async () => {
    const db = createSqliteDb(join(dir, 'stock.db'), { backupDays: 0, today: () => clock });
    await db.init();
    opened.push(db);
    return db;
  };
  const team = async (db: Db) => (await db.snapshot()).team!;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'stock-team-'));
    clock = TODAY;
  });
  afterEach(async () => {
    for (const db of opened.splice(0)) await db.close();
    rmSync(dir, { recursive: true, force: true });
  });

  it('starts with an empty team', async () => {
    const db = await open();
    expect(await team(db)).toEqual({
      members: [],
      templates: [cleaningTemplate()],
      days: {},
      schedule: {},
    });
  });

  it('members and templates: add, patch, order, remove', async () => {
    const db = await open();
    const ann = await db.team.addMember('Ann');
    const mari = await db.team.addMember('Mari');
    expect(ann).toEqual({ id: expect.any(String), name: 'Ann' });
    expect(await db.team.patchMember(ann.id, { archived: true })).toEqual({
      ...ann,
      archived: true,
    });
    expect(await db.team.patchMember(ann.id, { name: 'Anna', archived: false })).toEqual({
      id: ann.id,
      name: 'Anna',
    });
    expect(await db.team.patchMember('nope', { name: 'X' })).toBeNull();
    const a = await db.team.addTemplate({ title: 'Mop', description: '', minutes: 20, points: 20 });
    const b = await db.team.addTemplate({
      title: 'Windows',
      description: 'All floors',
      minutes: 60,
      points: 90,
      special: true,
    });
    expect(b).toEqual({
      id: expect.any(String),
      title: 'Windows',
      description: 'All floors',
      minutes: 60,
      points: 90,
      special: true,
    });
    expect(await db.team.patchTemplate(b.id, { special: false, points: 60 })).toEqual({
      ...b,
      special: undefined,
      points: 60,
    } as never);
    expect(await db.team.patchTemplate('nope', { title: 'X' })).toBeNull();
    expect((await db.team.orderTemplates([b.id])).map((t) => t.id)).toEqual([
      b.id,
      CLEANING_TEMPLATE_ID,
      a.id,
    ]);
    expect(await db.team.removeTemplate(a.id)).toBe(true);
    expect(await db.team.removeTemplate(a.id)).toBe(false);
    const t = await team(db);
    expect(t.members.map((m) => m.name)).toEqual(['Anna', 'Mari']);
    expect(t.templates).toEqual([
      { id: b.id, title: 'Windows', description: 'All floors', minutes: 60, points: 60 },
      cleaningTemplate(),
    ]);
    expect(await db.team.removeMember(mari.id)).toBe(true);
    expect(await db.team.removeMember(mari.id)).toBe(false);
  });

  it("addDayTask copies the template, later template edit doesn't change it", async () => {
    const db = await open();
    const ann = await db.team.addMember('Ann');
    const tpl = await db.team.addTemplate({
      title: 'Mop',
      description: 'Lobby',
      minutes: 20,
      points: 30,
      special: true,
    });
    const task = await db.team.addDayTask(TODAY, tpl.id, ann.id);
    expect(task).toEqual({
      id: expect.any(String),
      templateId: tpl.id,
      title: 'Mop',
      description: 'Lobby',
      minutes: 20,
      points: 30,
      special: true,
      memberId: ann.id,
    });
    expect(await db.team.addDayTask(TODAY, 'nope')).toBeUndefined();
    await db.team.patchTemplate(tpl.id, { title: 'Sweep', minutes: 5 });
    expect((await team(db)).days[TODAY]).toEqual([task]);
  });

  it('moveDayTask assigns, unassigns and reorders within the target list', async () => {
    const db = await open();
    const ann = await db.team.addMember('Ann');
    const tpl = await db.team.addTemplate({ title: 'T', description: '', minutes: 10, points: 10 });
    const p1 = (await db.team.addDayTask(TODAY, tpl.id))!;
    const p2 = (await db.team.addDayTask(TODAY, tpl.id))!;
    const p0 = (await db.team.addDayTask(TODAY, tpl.id, undefined, 0))!;
    const ids = async (memberId?: string) =>
      ((await team(db)).days[TODAY] ?? []).filter((t) => t.memberId === memberId).map((t) => t.id);
    expect(await ids()).toEqual([p0.id, p1.id, p2.id]);
    expect(await db.team.moveDayTask(TODAY, p1.id, ann.id)).toMatchObject({ memberId: ann.id });
    expect(await db.team.moveDayTask(TODAY, p2.id, ann.id, 0)).toMatchObject({ memberId: ann.id });
    expect(await ids(ann.id)).toEqual([p2.id, p1.id]);
    expect(await ids()).toEqual([p0.id]);
    // reorder within the member's list
    await db.team.moveDayTask(TODAY, p2.id, ann.id, 1);
    expect(await ids(ann.id)).toEqual([p1.id, p2.id]);
    // unassign to the front of the pool
    const back = await db.team.moveDayTask(TODAY, p1.id, null, 0);
    expect(back).not.toHaveProperty('memberId');
    expect(await ids()).toEqual([p1.id, p0.id]);
    expect(await ids(ann.id)).toEqual([p2.id]);
    expect(await db.team.moveDayTask(TODAY, 'nope', null)).toBeNull();
    expect(await db.team.moveDayTask(day(1), p1.id, null)).toBeNull();
  });

  it('setDone sets and clears doneAt', async () => {
    const db = await open();
    const tpl = await db.team.addTemplate({ title: 'T', description: '', minutes: 10, points: 10 });
    const task = (await db.team.addDayTask(TODAY, tpl.id))!;
    const done = (await db.team.setDone(TODAY, task.id, true)) as TeamDayTask;
    expect(done!.doneAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    expect((await team(db)).days[TODAY]![0]!.doneAt).toBe(done!.doneAt);
    const undone = await db.team.setDone(TODAY, task.id, false);
    expect(undone).not.toHaveProperty('doneAt');
    expect((await team(db)).days[TODAY]![0]).not.toHaveProperty('doneAt');
    expect(await db.team.setDone(TODAY, 'nope', true)).toBeNull();
    expect(await db.team.removeDayTask(TODAY, task.id)).toBe(true);
    expect(await db.team.removeDayTask(TODAY, task.id)).toBe(false);
    expect((await team(db)).days).toEqual({});
  });

  it('setHours 0 deletes the row', async () => {
    const db = await open();
    const ann = await db.team.addMember('Ann');
    await db.team.setHours(ann.id, TODAY, 7.5);
    await db.team.setHours(ann.id, day(1), 8);
    expect((await team(db)).schedule).toEqual({ [ann.id]: { [TODAY]: 7.5, [day(1)]: 8 } });
    await db.team.setHours(ann.id, TODAY, 6);
    await db.team.setHours(ann.id, day(1), 0);
    expect((await team(db)).schedule).toEqual({ [ann.id]: { [TODAY]: 6 } });
  });

  it('removeMember with day tasks → notEmpty', async () => {
    const db = await open();
    const ann = await db.team.addMember('Ann');
    const tpl = await db.team.addTemplate({ title: 'T', description: '', minutes: 10, points: 10 });
    await db.team.addDayTask(day(-3), tpl.id, ann.id);
    await db.team.setHours(ann.id, TODAY, 8);
    expect(await db.team.removeMember(ann.id)).toBe('notEmpty');
    expect((await team(db)).members).toHaveLength(1);
  });

  const sampleTeam = (): TeamData => ({
    members: [
      { id: 'm-2', name: 'Mari' },
      { id: 'm-1', name: 'Ann', archived: true },
    ],
    templates: [
      cleaningTemplate(),
      { id: 'tp-2', title: 'Windows', description: 'All', minutes: 60, points: 90, special: true },
      { id: 'tp-1', title: 'Mop', description: '', minutes: 20, points: 20 },
    ],
    days: {
      [TODAY]: [
        {
          id: 'd-2',
          templateId: 'tp-2',
          title: 'Windows',
          description: 'All',
          minutes: 60,
          points: 90,
          special: true,
          memberId: 'm-2',
          doneAt: '2026-12-02T10:00:00.000Z',
        },
        { id: 'd-1', title: 'Old copy', description: '', minutes: 5, points: 5 },
      ],
      [day(-1)]: [
        {
          id: 'd-3',
          templateId: 'tp-1',
          title: 'Mop',
          description: '',
          minutes: 20,
          points: 20,
          memberId: 'm-1',
        },
      ],
    },
    schedule: { 'm-2': { [TODAY]: 8, [day(1)]: 7.5 }, 'm-1': { [day(-1)]: 4 } },
    dayTemplates: [
      {
        id: 'dt-1',
        name: 'Short day',
        tasks: [
          { templateId: 'tp-1', title: 'Mop', description: '', minutes: 10, points: 10 },
          { title: 'Old copy', description: '', minutes: 5, points: 5, special: true },
        ],
      },
      { id: 'dt-2', name: 'Empty', tasks: [] },
    ],
    dayTemplateOf: { [TODAY]: 'dt-1' },
  });

  it('snapshot → fill round-trips team', async () => {
    const db = await open();
    await db.replace({ ...emptyStockData(), team: sampleTeam() });
    expect(await team(db)).toEqual(sampleTeam());
    const snap = await db.snapshot();
    const other = await (async () => {
      await db.close();
      return open();
    })();
    expect(await other.snapshot()).toEqual(snap);
    // the backup format carries it
    const parsed = backupSchema.parse(JSON.parse(JSON.stringify(snap)));
    expect(parsed.team).toEqual(sampleTeam());
  });

  it('restore of a backup without team keeps the stored team', async () => {
    const db = await open();
    await db.replace({ ...emptyStockData(), team: sampleTeam() });
    const old: Partial<StockData> = {
      ...emptyStockData(),
      items: [{ id: 'i', name: 'Towel', multipliers: {} }],
    };
    delete old.team;
    await db.replace(backupSchema.parse(old));
    const snap = await db.snapshot();
    expect(snap.items).toHaveLength(1);
    expect(snap.team).toEqual(sampleTeam());
    // a backup with team replaces it
    await db.replace(
      backupSchema.parse({ ...old, team: { members: [], templates: [], days: {}, schedule: {} } }),
    );
    expect(await team(db)).toEqual({
      members: [],
      templates: [cleaningTemplate()],
      days: {},
      schedule: {},
    });
  });

  it('prune drops team days older than 400 days', async () => {
    const db = await open();
    await db.replace({
      ...emptyStockData(),
      team: {
        members: [{ id: 'm', name: 'Ann' }],
        templates: [],
        days: {
          [day(-401)]: [
            { id: 'old', title: 'Old', description: '', minutes: 1, points: 1, memberId: 'm' },
          ],
          [day(-400)]: [
            { id: 'kept', title: 'Kept', description: '', minutes: 1, points: 1, memberId: 'm' },
          ],
        },
        schedule: { m: { [day(-401)]: 8, [day(-400)]: 6 } },
      },
    });
    const t = await team(db);
    expect(Object.keys(t.days)).toEqual([day(-400)]);
    expect(t.schedule).toEqual({ m: { [day(-400)]: 6 } });
    clock = day(1);
    await db.team.addMember('Mari');
    const later = await team(db);
    expect(later.days).toEqual({});
    expect(later.schedule).toEqual({});
  });
});
