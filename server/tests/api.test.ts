import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  addDays,
  formatDate,
  todayLocal,
  type Group,
  type Item,
  type Location,
  type StockData,
  type Task,
  type TaskGroup,
  cleaningTemplate,
} from '@app/shared';
import { setup, type TestEnv } from './helpers';

// Stock dates relative to today: stock data older than HISTORY_DAYS + 2 days is pruned.
const ago = (n: number) => formatDate(addDays(todayLocal(), -n));
const D1 = ago(10);
const D2 = ago(9);
const D3 = ago(8);
const D5 = ago(6);
const D6 = ago(5);
const D7 = ago(4);

describe('REST API', () => {
  let env: TestEnv;
  let towel: Item;
  let double: Group;
  let floor1: Location;

  beforeAll(async () => {
    env = await setup();
  });
  afterAll(async () => {
    await env.cleanup();
  });

  it('the CSP allows images from cataas.com and nothing else new (#111)', async () => {
    const res = await env.api().get('/api/health').expect(200);
    const csp = String(res.headers['content-security-policy']);
    expect(csp).toContain("img-src 'self' data: https://cataas.com;");
    expect(csp).toContain("default-src 'self';");
    expect(csp.match(/cataas/g)).toHaveLength(1);
  });

  const data = async () => (await env.api().get('/api/data').expect(200)).body as StockData;

  it('health is ok', async () => {
    const res = await env.api().get('/api/health').expect(200);
    // Run from source: no build stamp
    expect(res.body).toMatchObject({ status: 'ok', db: 'sqlite', builtAt: null, commit: 'source' });
  });

  it('health reports the server time zone', async () => {
    const res = await env.api().get('/api/health').expect(200);
    expect(res.body.timeZone).toBeTruthy();
    expect(res.body.timeZone).toBe(Intl.DateTimeFormat().resolvedOptions().timeZone);
  });

  it('starts empty', async () => {
    expect(await data()).toEqual({
      items: [],
      groups: [],
      locations: [],
      records: {},
      groupRecords: {},
      counts: {},
      tasks: [],
      taskGroups: [{ id: 'default', name: '' }],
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
      team: { members: [], templates: [cleaningTemplate()], days: {}, schedule: {} },
    });
  });

  it('unknown api route is a JSON 404', async () => {
    const res = await env.api().get('/api/nope').expect(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });

  describe('setup', () => {
    it('creates items, groups and rooms', async () => {
      towel = (await env.api().post('/api/items').send({ name: ' Towel ' }).expect(201)).body;
      double = (await env.api().post('/api/groups').send({ name: 'DOUBLE' }).expect(201)).body;
      floor1 = (await env.api().post('/api/locations').send({ name: '1 level' }).expect(201)).body;
      expect(towel).toMatchObject({ name: 'Towel', multipliers: {} });
      expect(double.name).toBe('DOUBLE');
      expect(floor1.name).toBe('1 level');
    });

    it('renames and sets items per departure', async () => {
      const res = await env
        .api()
        .patch(`/api/items/${towel.id}`)
        .send({ name: 'Bath towel', multipliers: { [double.id]: 2 } })
        .expect(200);
      expect(res.body).toMatchObject({ name: 'Bath towel', multipliers: { [double.id]: 2 } });
      await env.api().patch(`/api/groups/${double.id}`).send({ name: 'TWIN' }).expect(200);
      await env.api().patch('/api/locations/nope').send({ name: 'x' }).expect(404);
    });

    it('saves the Stock page card order', async () => {
      const res = await env
        .api()
        .put('/api/stock-cards/order')
        .send({ order: ['overview'] })
        .expect(200);
      expect(res.body).toEqual(['overview', 'departures', 'items']);
      expect((await data()).stockCards).toEqual(['overview', 'departures', 'items']);
      await env
        .api()
        .put('/api/stock-cards/order')
        .send({ order: ['nope'] })
        .expect(400);
    });

    it('saves the salute text; blank resets it', async () => {
      const res = await env.api().patch('/api/settings').send({ saluteText: ' Hurraa! ' });
      expect(res.status).toBe(200);
      expect(res.body).toEqual({ saluteText: 'Hurraa!' });
      expect((await data()).settings).toEqual({ saluteText: 'Hurraa!' });
      await env
        .api()
        .patch('/api/settings')
        .send({ saluteText: 'x'.repeat(13) })
        .expect(400);
      await env.api().patch('/api/settings').send({ saluteText: '' }).expect(200);
      expect((await data()).settings).toEqual({});
    });

    it('validates input', async () => {
      const res = await env
        .api()
        .patch(`/api/items/${towel.id}`)
        .send({ multipliers: { [double.id]: -1 } })
        .expect(400);
      expect(res.body.error.code).toBe('BAD_REQUEST');
    });
  });

  describe('daily figures', () => {
    it('patches a record field by field; null clears', async () => {
      const url = `/api/records/${towel.id}/${D1}`;
      await env.api().patch(url).send({ i: 20 }).expect(200);
      const res = await env.api().patch(url).send({ mc: 3 }).expect(200);
      expect(res.body).toEqual({ i: 20, mc: 3 });
      await env.api().patch(url).send({ mc: null }).expect(200);
      expect((await data()).records[towel.id]).toEqual({ [D1]: { i: 20 } });
    });

    it('rejects bad dates and unknown items', async () => {
      await env.api().patch(`/api/records/${towel.id}/2026-1-1`).send({ i: 1 }).expect(400);
      await env.api().patch(`/api/records/nope/${D1}`).send({ i: 1 }).expect(404);
    });

    it('sets departures; 0 clears them', async () => {
      await env.api().put(`/api/departures/${double.id}/${D2}`).send({ d: 3 }).expect(200);
      await env.api().put(`/api/departures/${double.id}/${D3}`).send({ d: 1 }).expect(200);
      await env.api().put(`/api/departures/${double.id}/${D3}`).send({ d: 0 }).expect(200);
      expect((await data()).groupRecords).toEqual({ [double.id]: { [D2]: { d: 3 } } });
    });

    it('saves room counts and returns the whole day', async () => {
      const url = `/api/counts/${D2}/${floor1.id}/${towel.id}`;
      const res = await env.api().put(url).send({ value: 0 }).expect(200);
      expect(res.body).toEqual({ [floor1.id]: { [towel.id]: 0 } });
      const cleared = await env.api().put(url).send({ value: null }).expect(200);
      expect(cleared.body).toEqual({});
      await env.api().put(url).send({ value: 12 }).expect(200);
      await env.api().put(`/api/counts/${D2}/nope/${towel.id}`).send({ value: 1 }).expect(404);
    });
  });

  describe('checklist', () => {
    const day = (n: number) => formatDate(addDays(todayLocal(), n));
    const today = day(0);
    const yesterday = day(-1);
    let beds: Task;
    let bins: Task;
    const task = async (id: string) => (await data()).tasks.find((t) => t.id === id);

    it('creates, edits and reorders tasks', async () => {
      beds = (
        await env
          .api()
          .post('/api/tasks')
          .send({ name: 'Beds', description: 'Fold', from: yesterday })
          .expect(201)
      ).body;
      bins = (await env.api().post('/api/tasks').send({ name: 'Bins', from: today }).expect(201))
        .body;
      expect(bins).toMatchObject({ description: '', added: today });
      await env.api().post('/api/tasks').send({ name: 'No day' }).expect(400);
      await env
        .api()
        .patch(`/api/tasks/${beds.id}`)
        .send({ description: 'Fold corners', from: today })
        .expect(200);
      await env.api().patch('/api/tasks/nope').send({ name: 'x', from: today }).expect(404);
      const res = await env
        .api()
        .put('/api/tasks/order')
        .send({ ids: [bins.id] })
        .expect(200);
      expect((res.body as Task[]).map((t) => t.name)).toEqual(['Bins', 'Beds']);
    });

    it('keeps the old wording on the days before an edit', async () => {
      expect(await task(beds.id)).toEqual({
        id: beds.id,
        name: 'Beds',
        description: 'Fold corners',
        added: yesterday,
        earlier: [{ name: 'Beds', description: 'Fold', until: today }],
        group: 'default',
      });
    });

    it('ticks tasks per day and returns the whole day', async () => {
      const url = `/api/checks/${today}/${beds.id}`;
      const res = await env.api().put(url).send({ done: true }).expect(200);
      const time = res.body[beds.id] as string;
      expect(Date.parse(time)).not.toBeNaN();
      // ticking again keeps the first time
      expect((await env.api().put(url).send({ done: true })).body).toEqual({ [beds.id]: time });
      await env.api().put(`/api/checks/${today}/${bins.id}`).send({ done: true }).expect(200);
      const off = await env.api().put(`/api/checks/${today}/${bins.id}`).send({ done: false });
      expect(off.body).toEqual({ [beds.id]: time });
      await env.api().put(`/api/checks/${today}/nope`).send({ done: true }).expect(404);
      // Bins was added today: it was not on yesterday's list
      await env.api().put(`/api/checks/${yesterday}/${bins.id}`).send({ done: true }).expect(404);
      await env.api().put(`/api/checks/${yesterday}/${beds.id}`).send({ done: true }).expect(200);
    });

    it('ticks checklist lines of a task per day; removing the task drops them', async () => {
      const towels = (await env.api().post('/api/tasks').send({ name: 'Towels', from: yesterday }))
        .body as { id: string };
      const url = `/api/checks/${today}/${towels.id}`;
      const lines = (day: object) => Object.keys(day).filter((k) => k.includes('#'));
      const res = await env.api().put(url).send({ done: true, item: 'k1' }).expect(200);
      expect(lines(res.body)).toEqual([`${towels.id}#k1`]);
      expect(res.body[towels.id]).toBeUndefined(); // the task itself stays unticked
      await env.api().put(url).send({ done: true, item: 'Bad key!' }).expect(400);
      await env.api().put(`/api/checks/${today}/nope`).send({ done: true, item: 'k1' }).expect(404);
      const off = await env.api().put(url).send({ done: false, item: 'k1' });
      expect(lines(off.body)).toEqual([]);
      await env.api().put(url).send({ done: true, item: 'k2' }).expect(200);
      await env.api().put(`/api/checks/${today}/${beds.id}`).send({ done: true, item: 'k2' });
      await env.api().delete(`/api/tasks/${towels.id}/${today}`).expect(204);
      expect(lines((await data()).checks[today]!)).toEqual([`${beds.id}#k2`]);
      await env.api().put(`/api/checks/${today}/${beds.id}`).send({ done: false, item: 'k2' });
      await env.api().delete(`/api/tasks/${towels.id}/${yesterday}`).expect(204);
    });

    it('saves notes; empty clears', async () => {
      await env.api().put(`/api/notes/${today}`).send({ text: 'Out of soap' }).expect(200);
      await env.api().put('/api/notes/2026-1-1').send({ text: 'x' }).expect(400);
      expect((await data()).notes).toEqual({ [today]: 'Out of soap' });
      await env.api().put(`/api/notes/${today}`).send({ text: '  ' }).expect(200);
      expect((await data()).notes).toEqual({});
    });

    it('deletes ticks and notes older than 30 days', async () => {
      const old = day(-31);
      const kept = day(-30);
      const linen = (await env.api().post('/api/tasks').send({ name: 'Linen', from: old })).body;
      await env.api().put(`/api/notes/${old}`).send({ text: 'old' }).expect(200);
      await env.api().put(`/api/notes/${kept}`).send({ text: 'kept' }).expect(200);
      await env.api().put(`/api/checks/${old}/${linen.id}`).send({ done: true }).expect(200);
      const d = await data();
      expect(d.notes).toEqual({ [kept]: 'kept' });
      expect(d.checks[old]).toBeUndefined();
      // ...and task history from before then
      expect(d.tasks.find((t) => t.id === linen.id)).toEqual({
        id: linen.id,
        name: 'Linen',
        description: '',
        group: 'default',
      });
      await env
        .api()
        .patch(`/api/tasks/${linen.id}`)
        .send({ name: 'Linen 2', from: day(-35) });
      await env
        .api()
        .patch(`/api/tasks/${linen.id}`)
        .send({ name: 'Linen 3', from: day(-5) });
      expect(await task(linen.id)).toMatchObject({
        name: 'Linen 3',
        earlier: [{ name: 'Linen 2', until: day(-5) }],
      });
      await env
        .api()
        .delete(`/api/tasks/${linen.id}/${day(-31)}`)
        .expect(204);
      expect(await task(linen.id)).toBeUndefined();
    });

    it('removing a task keeps it, and its ticks, on the days before', async () => {
      await env.api().delete(`/api/tasks/${beds.id}/${today}`).expect(204);
      await env.api().delete(`/api/tasks/${beds.id}/2026-1-1`).expect(400);
      expect(await task(beds.id)).toMatchObject({ removed: today });
      const d = await data();
      expect(Object.keys(d.checks[yesterday]!)).toEqual([beds.id]);
      expect(d.checks[today]).toBeUndefined();
      await env.api().put(`/api/checks/${today}/${beds.id}`).send({ done: true }).expect(404);
    });

    it('removing a task on the day it was added deletes it', async () => {
      await env.api().delete(`/api/tasks/${bins.id}/${today}`).expect(204);
      expect(await task(bins.id)).toBeUndefined();
      await env.api().delete(`/api/tasks/${bins.id}/${today}`).expect(404);
    });

    it('manages groups: create, rename, reorder, move a task in, delete', async () => {
      const groups = async () => (await data()).taskGroups;
      const service = (
        await env.api().post('/api/task-groups').send({ name: ' Service ' }).expect(201)
      ).body as TaskGroup;
      expect(service.name).toBe('Service');
      await env.api().patch(`/api/task-groups/${service.id}`).send({ name: 'Bar' }).expect(200);
      await env.api().patch('/api/task-groups/nope').send({ name: 'x' }).expect(404);
      await env
        .api()
        .put('/api/task-groups/order')
        .send({ ids: [service.id] })
        .expect(200);
      expect((await groups()).map((g) => g.name)).toEqual(['Bar', '']);

      const trays = (
        await env
          .api()
          .post('/api/tasks')
          .send({ name: 'Trays', from: today, group: service.id })
          .expect(201)
      ).body as Task;
      expect(trays.group).toBe(service.id);
      const ids = (await data()).tasks.map((t) => t.id);
      await env
        .api()
        .put('/api/tasks/order')
        .send({ ids, move: { id: trays.id, group: 'default' } })
        .expect(200);
      expect((await task(trays.id))!.group).toBe('default');

      const other = (
        await env.api().post('/api/tasks').send({ name: 'Cups', from: today, group: service.id })
      ).body as Task;
      // The first group: its tasks go to the one below
      await env.api().delete(`/api/task-groups/${service.id}`).expect(204);
      expect(await groups()).toEqual([{ id: 'default', name: '' }]);
      expect((await task(other.id))!.group).toBe('default');
      await env.api().delete(`/api/task-groups/${service.id}`).expect(404);
      const last = await env.api().delete('/api/task-groups/default').expect(409);
      expect(last.body.error.code).toBe('CONFLICT');
    });
  });

  describe('removing', () => {
    it('a group drops its departures and multipliers', async () => {
      const g = (await env.api().post('/api/groups').send({ name: 'TRIPLE' })).body as Group;
      await env
        .api()
        .patch(`/api/items/${towel.id}`)
        .send({ multipliers: { [g.id]: 1 } });
      await env.api().put(`/api/departures/${g.id}/${D5}`).send({ d: 2 });
      await env.api().delete(`/api/groups/${g.id}`).expect(204);
      const d = await data();
      expect(d.groupRecords[g.id]).toBeUndefined();
      expect(d.items[0]!.multipliers[g.id]).toBeUndefined();
    });

    it('a room keeps its counts (they still count in the totals)', async () => {
      await env.api().delete(`/api/locations/${floor1.id}`).expect(204);
      const d = await data();
      expect(d.locations).toEqual([]);
      expect(d.counts[D2]).toEqual({ [floor1.id]: { [towel.id]: 12 } });
    });
  });

  describe('backup', () => {
    it('restores an old-format backup, counts included', async () => {
      const backup = {
        items: [{ id: '1', name: 'Pillow case', multipliers: { g_1: 2 } }],
        records: { '1': { [D6]: { c: '', i: 25, m: null, mc: null } } },
        groups: [{ id: 'g_1', name: 'DOUBLE' }],
        groupRecords: { g_1: { [D7]: { d: '' } } },
        locations: [{ id: 'l_1', name: 'Cleaning room' }],
        counts: { [D7]: { l_1: { '1': 5 } } },
      };
      await env.api().post('/api/restore').send(backup).expect(200);
      const d = await data();
      expect(d.items).toEqual(backup.items);
      expect(d.records).toEqual({ '1': { [D6]: { i: 25 } } });
      expect(d.groupRecords).toEqual({});
      expect(d.counts).toEqual(backup.counts);
    });

    it('rejects files that are not backups', async () => {
      await env.api().post('/api/restore').send({ foo: 1 }).expect(400);
    });

    it('restores room cards, unit statuses, cleanings and thresholds unchanged', async () => {
      const before = await data();
      const backup: StockData = {
        ...before,
        rooms: [
          { id: 'r_1', number: '101', type: 'rt_1', note: 'Sea view' },
          { id: 'r_2', number: '102' },
        ],
        roomTypes: [{ id: 'rt_1', name: 'Double' }],
        roomUnits: [{ id: 'u_1', name: 'Bed', group: 'ug_1' }],
        roomUnitGroups: [{ id: 'ug_1', name: 'Furniture' }],
        roomStatuses: [
          { id: 's_ok', name: 'Clean', color: 'green' },
          { id: 's_bad', name: 'Broken', color: 'red' },
        ],
        unitStatus: {
          r_1: { u_1: { status: 's_bad', by: 'Ann', at: '2026-11-01T08:00:00.000Z', note: 'leg' } },
        },
        cleanings: {
          r_1: [
            { date: D7, by: 'Ann' },
            { date: D5, by: 'Bo' },
          ],
        },
        settings: { ...before.settings, cleanGreenDays: 10, cleanYellowDays: 20 },
      };
      await env.api().post('/api/restore').send(backup).expect(200);
      const d = await data();
      expect(d.rooms).toEqual(backup.rooms);
      expect(d.roomTypes).toEqual(backup.roomTypes);
      expect(d.roomUnits).toEqual(backup.roomUnits);
      expect(d.roomUnitGroups).toEqual(backup.roomUnitGroups);
      expect(d.roomStatuses).toEqual(backup.roomStatuses);
      expect(d.unitStatus).toEqual(backup.unitStatus);
      expect(d.cleanings).toEqual(backup.cleanings);
      expect(d.settings).toEqual(backup.settings);
    });

    it('writes a start-of-day copy before the first change', async () => {
      await env.db.close();
      expect(existsSync(join(env.dir, 'backups'))).toBe(true);
      // (the restores above also left their pre-restore copies, #181)
      const copies = readdirSync(join(env.dir, 'backups')).filter((f) => f.startsWith('db-'));
      expect(copies).toHaveLength(1);
      // The first change of the day was creating "Towel": the copy is the empty file from before it
      const copy = JSON.parse(readFileSync(join(env.dir, 'backups', copies[0]!), 'utf8'));
      expect(copy.items).toEqual([]);
    });
  });
});
