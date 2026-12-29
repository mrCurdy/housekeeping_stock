import Database from 'better-sqlite3';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { addDays, formatDate, todayLocal } from '@app/shared';
import { afterEach, describe, expect, it } from 'vitest';
import { seedData } from '../src/seed/data';
import { setup, type TestEnv } from './helpers';

const today = formatDate(todayLocal());
const ago = (n: number) => formatDate(addDays(todayLocal(), -n));
const PNG =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';

let envs: TestEnv[] = [];
const open = async () => {
  const env = await setup();
  envs.push(env);
  return env;
};
afterEach(async () => {
  for (const e of envs) await e.cleanup();
  envs = [];
});

const sorted = (v: unknown): unknown =>
  Array.isArray(v)
    ? v.map(sorted)
    : v && typeof v === 'object'
      ? Object.fromEntries(
          Object.entries(v)
            .sort(([a], [b]) => a.localeCompare(b))
            .map(([k, x]) => [k, sorted(x)]),
        )
      : v;

/** Every dataset table, row by row in insert order. `at` of cleanings/notes isn't backed up. */
function dump(env: TestEnv) {
  const sql = new Database(join(env.dir, 'stock.db'), { readonly: true });
  const skip = ['_migrations', 'sessions', 'pins', 'member_pins', 'qr_links', 'guide_images'];
  const tables = sql
    .prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name")
    .all() as { name: string }[];
  const out: Record<string, string[]> = {};
  for (const { name } of tables) {
    if (skip.includes(name) || name.startsWith('sqlite_')) continue;
    const rows = sql.prepare(`SELECT * FROM ${name}`).all() as Record<string, unknown>[];
    out[name] = rows
      .map((r) => {
        if (name === 'cleanings' || name === 'room_notes') delete r.at;
        // JSON columns: compare the value, not the key order
        for (const [k, v] of Object.entries(r))
          if (typeof v === 'string' && /^[[{]/.test(v)) r[k] = sorted(JSON.parse(v));
        return JSON.stringify(r);
      })
      .sort();
  }
  sql.close();
  return out;
}

/** The demo data plus what the seed doesn't have (guides, a day template, settings, colours). */
async function fill(env: TestEnv) {
  const api = env.api();
  await env.db.replace(seedData(today));
  const guide = (await api.post('/api/guides').send({ title: 'Rooms', lang: 'en' }).expect(201))
    .body;
  const image = (
    await api.post('/api/guide-images').send({ full: PNG, thumb: PNG, w: 1, h: 1 }).expect(201)
  ).body;
  const topic = (
    await api
      .post(`/api/guides/${guide.id}/topics`)
      .send({ title: 'Bed', text: '=1+1', lang: 'ru' })
      .expect(201)
  ).body;
  await api
    .patch(`/api/guide-topics/${topic.id}`)
    .send({
      photos: [{ imageId: image.id, caption: 'c', w: 1, h: 1, tone: 'do' }],
      checklist: [{ id: 'a1', text: 'Sheet' }],
      lang: 'et',
    })
    .expect(200);
  await api.post('/api/team/day-templates').send({ name: 'Usual', date: today }).expect(201);
  await api
    .patch('/api/settings')
    .send({
      saluteText: 'Hi',
      cleanGreenDays: 0,
      cleanYellowDays: 9,
      teamLevels: { silver: 50, gold: 70 },
      rolePermissions: { housekeeper: ['count'], reception: [] },
    })
    .expect(200);
}

describe('backup and restore', () => {
  it('a backup restored into an empty database gives the same rows in every table', async () => {
    const a = await open();
    await fill(a);
    const backup = (await a.api().get('/api/data?full=1').expect(200)).body;
    const b = await open();
    await b.api().post('/api/restore').send(backup).expect(200);
    const before = dump(a);
    const after = dump(b);
    for (const table of ['items', 'guide_topics', 'team_day_templates', 'settings'])
      expect(before[table]!.length).toBeGreaterThan(0);
    expect(after).toEqual(before);
  });

  it('the daily snapshot is a file Restore takes: it brings back the start of the day', async () => {
    const env = await open();
    await env.api().post('/api/items').send({ name: 'Towel' }).expect(201);
    const file = join(env.dir, 'backups', `db-${today}.json`);
    expect(readdirSync(join(env.dir, 'backups'))).toEqual([`db-${today}.json`]);
    await env
      .api()
      .post('/api/restore')
      .send(JSON.parse(readFileSync(file, 'utf8')))
      .expect(200);
    expect((await env.db.snapshot()).items).toEqual([]);
  });

  it('a restore that fails half way keeps the old data and photos', async () => {
    const env = await open();
    await fill(env);
    const before = dump(env);
    const backup = (await env.api().get('/api/data?full=1').expect(200)).body;
    backup.items.push(backup.items[0]);
    const res = await env.api().post('/api/restore').send(backup);
    expect(res.status).toBeGreaterThanOrEqual(400);
    expect(JSON.stringify(res.body)).not.toMatch(/sqlite|constraint|items\.id/i);
    expect(dump(env)).toEqual(before);
    // Past the validation (#179) the database's own key stops it: the transaction rolls back
    await expect(env.db.replace(backup)).rejects.toThrow();
    expect(dump(env)).toEqual(before);
    const sql = new Database(join(env.dir, 'stock.db'), { readonly: true });
    expect(sql.prepare('SELECT count(*) n FROM guide_images').get()).toEqual({ n: 1 });
    sql.close();
  });

  it('#179: a backup with a repeated id is refused as a bad request, not a 500', async () => {
    const env = await open();
    await fill(env);
    const backup = (await env.api().get('/api/data?full=1').expect(200)).body;
    backup.items.push(backup.items[0]);
    const res = await env.api().post('/api/restore').send(backup);
    expect(res.status).toBe(400);
  });

  // A backup as plain JSON, to damage it
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  type Backup = Record<string, any>;

  const broken: [string, (b: Backup) => void, (b: Backup) => unknown][] = [
    [
      'a cleaning date',
      (b) => Object.values<unknown[]>(b.cleanings)[0]!.push({ date: '1.2.2026', by: 'x' }),
      (b) => Object.keys(b.cleanings).length,
    ],
    ['a room without an id', (b) => b.rooms.push({ number: '9' }), (b) => b.rooms.length],
    [
      'a team day key',
      (b) => (b.team.days['2026-1-5'] = []),
      (b) => Object.keys(b.team.days).length,
    ],
    [
      'a room note without a date',
      (b) => (b.roomNotes.x = [{ id: 'n', text: 't' }]),
      (b) => Object.keys(b.roomNotes).length,
    ],
  ];
  for (const [name, damage, size] of broken) {
    it(`#178: one bad entry (${name}) does not empty the whole section`, async () => {
      const env = await open();
      await fill(env);
      await env
        .api()
        .post(`/api/rooms/${(await env.db.snapshot()).rooms[0]!.id}/notes`)
        .send({ by: 'Anna', text: 'note' })
        .expect(201);
      const backup = (await env.api().get('/api/data?full=1').expect(200)).body;
      const had = size(backup);
      expect(had).toBeGreaterThan(0);
      damage(backup);
      // Either the file is refused (nothing changes) or only the bad entry is dropped
      await env.api().post('/api/restore').send(backup);
      expect(size((await env.api().get('/api/data?full=1')).body)).toBe(had);
    });
  }

  const wrong: [string, (b: Backup) => void][] = [
    ['rooms not a list', (b) => (b.rooms = {})],
    ['team without its lists', (b) => (b.team = { members: {} })],
    ['team not an object', (b) => (b.team = [])],
    ['guides not an object', (b) => (b.guides = 'x')],
    ['settings not an object', (b) => (b.settings = 'x')],
    ['a bad multiplier', (b) => (b.items[0].multipliers = { g: 'a', h: 2 })],
    ['an unknown room status shape', (b) => (b.unitStatus = { r: { u: 'x' } })],
    ['a schedule date', (b) => (b.team.schedule.x = { '2026-1-5': 8 })],
    ['a day template date key', (b) => (b.team.dayTemplateOf = { [today]: 't', '2026-1-5': 't' })],
    ['an empty day template id', (b) => (b.team.dayTemplateOf = { [today]: '' })],
    ['role permissions not an object', (b) => (b.settings.rolePermissions = 'x')],
    ['a role permission list missing', (b) => delete b.settings.rolePermissions.reception],
    ['an unknown permission', (b) => (b.settings.rolePermissions.housekeeper = ['cuont'])],
    ['team levels as text', (b) => (b.settings.teamLevels = { silver: '50', gold: 70 })],
    ['team levels the wrong way round', (b) => (b.settings.teamLevels = { silver: 90, gold: 75 })],
  ];
  it.each(wrong)('#178: %s is refused and nothing changes', async (_name, damage) => {
    const env = await open();
    await fill(env);
    const backup = (await env.api().get('/api/data?full=1').expect(200)).body;
    const before = dump(env);
    damage(backup);
    await env.api().post('/api/restore').send(backup).expect(400);
    expect(dump(env)).toEqual(before);
  });

  it('#178: old role names and admin-only permissions are dropped, the rest is kept', async () => {
    const env = await open();
    await fill(env);
    const backup = (await env.api().get('/api/data?full=1').expect(200)).body;
    backup.settings.rolePermissions = {
      worker: ['daily'],
      counter: ['count'],
      housekeeper: ['setup', 'count', 'team'],
      reception: [],
    };
    await env.api().post('/api/restore').send(backup).expect(200);
    expect((await env.db.snapshot()).settings.rolePermissions).toEqual({
      housekeeper: ['count'],
      reception: [],
    });
  });

  it('an old backup (stock only) keeps the team and the guides and prunes old stock', async () => {
    const env = await open();
    await fill(env);
    const team = dump(env).team_members;
    const guides = dump(env).guide_topics;
    await env
      .api()
      .post('/api/restore')
      .send({
        items: [{ id: 'i', name: 'Towel' }],
        records: { i: { [ago(200)]: { m: '7' }, [today]: { i: '' } } },
      })
      .expect(200);
    const snap = await env.db.snapshot();
    expect(snap.records).toEqual({ i: { [ago(33)]: { m: 7 } } });
    expect(snap.rooms).toEqual([]);
    expect(dump(env).team_members).toEqual(team);
    expect(dump(env).guide_topics).toEqual(guides);
  });
});
