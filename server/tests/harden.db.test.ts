import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { formatDate, todayLocal } from '@app/shared';
import Database from 'better-sqlite3';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createSqliteDb } from '../src/db/sqlite';
import { migrations } from '../src/db/sqlite/migrations';
import { setup, type TestEnv } from './helpers';

const today = formatDate(todayLocal());

/** A database as version `version` left it: the first `version` migrations and a little data. */
function oldDb(path: string, version: number) {
  const sql = new Database(path);
  sql.exec(
    'CREATE TABLE _migrations (id INTEGER PRIMARY KEY, name TEXT NOT NULL, applied_at TEXT NOT NULL)',
  );
  for (const m of migrations.slice(0, version)) {
    sql.exec(m.sql);
    sql.prepare('INSERT INTO _migrations VALUES (?, ?, ?)').run(m.id, m.name, today);
  }
  sql.exec(`
    INSERT INTO items (id, name, pos) VALUES ('i1', 'Towel', 0);
    INSERT INTO locations (id, name, pos) VALUES ('l1', 'Store', 0);
    INSERT INTO counts (date, location_id, item_id, value) VALUES ('${today}', 'l1', 'i1', 7);
    INSERT INTO tasks (id, name, description, pos) VALUES ('t1', 'Air rooms', '', 0);
    INSERT INTO pins (role, hash) VALUES ('${version < 6 ? 'worker' : 'housekeeper'}', 'h');
  `);
  if (version >= 5) sql.exec("INSERT INTO rooms (id, number) VALUES ('r1', '101')");
  sql.close();
}

describe('database: migrations and damaged files', () => {
  let dir: string;
  let path: string;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'stock-db-'));
    path = join(dir, 'stock.db');
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  const versions = migrations.map((m) => m.id - 1).slice(1);

  it.each(versions)('upgrades a version %i database once, keeping its data', async (version) => {
    oldDb(path, version);
    for (let start = 0; start < 2; start++) {
      const db = createSqliteDb(path, { backupDays: 0 });
      await db.init();
      const data = await db.snapshot();
      expect(data.items.map((i) => i.name)).toEqual(['Towel']);
      expect(data.counts[today]).toEqual({ l1: { i1: 7 } });
      expect(data.tasks).toMatchObject([{ id: 't1', name: 'Air rooms' }]);
      expect(data.rooms).toHaveLength(version >= 5 ? 1 : 0);
      expect(data.team!.templates.filter((t) => t.kind === 'cleaning')).toHaveLength(1);
      expect(await db.auth.pinHashes()).toEqual({ housekeeper: 'h' });
      await db.close();
    }
    const sql = new Database(path);
    expect(sql.prepare('SELECT COUNT(*) AS n FROM _migrations').get()).toEqual({
      n: migrations.length,
    });
    sql.close();
  });

  it('refuses to start on a damaged file and leaves it as it was', async () => {
    const junk = 'not a database '.repeat(500);
    writeFileSync(path, junk);
    const db = createSqliteDb(path, { backupDays: 0 });
    await expect(db.init()).rejects.toThrow(/not a database/);
    await db.close();
    expect(readFileSync(path, 'utf8')).toBe(junk);
  });
});

describe('database: transactions, SQL input, images', () => {
  let env: TestEnv;
  beforeEach(async () => {
    env = await setup();
  });
  afterEach(() => env.cleanup());

  const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0]).toString('base64');
  const upload = async () =>
    (
      await env
        .api()
        .post('/api/guide-images')
        .send({ full: jpeg, thumb: jpeg, w: 8, h: 8 })
        .expect(201)
    ).body.id as string;
  const topics = async () => {
    const guide = (await env.api().post('/api/guides').send({ title: 'G' }).expect(201)).body;
    const make = async (title: string) =>
      (await env.api().post(`/api/guides/${guide.id}/topics`).send({ title, text: '' }).expect(201))
        .body.id as string;
    return [await make('A'), await make('B')] as const;
  };

  it('a change that fails half way leaves nothing behind', async () => {
    await env.api().post('/api/items').send({ name: 'Towel' }).expect(201);
    const before = await env.db.snapshot();
    const twice = { id: 'same', name: 'x' };
    await expect(env.db.replace({ ...before, locations: [twice, twice] })).rejects.toThrow(
      /UNIQUE/,
    );
    expect(await env.db.snapshot()).toEqual(before);
  });

  it('keeps SQL text in names and ids as plain text', async () => {
    const name = "x'); DROP TABLE items; --";
    const item = (await env.api().post('/api/items').send({ name }).expect(201)).body;
    await env
      .api()
      .delete(`/api/items/${encodeURIComponent("' OR 1=1 --")}`)
      .expect(404);
    expect((await env.db.snapshot()).items).toMatchObject([{ id: item.id, name }]);
  });

  it('a file locked by another process fails the change, storing nothing', async () => {
    const other = new Database(join(env.dir, 'stock.db'));
    other.exec('BEGIN IMMEDIATE');
    const res = await env.api().post('/api/items').send({ name: 'Towel' });
    other.exec('ROLLBACK');
    other.close();
    expect(res.status).toBe(500);
    expect(JSON.stringify(res.body)).not.toMatch(/SQLITE|locked|stock\.db/);
    expect((await env.db.snapshot()).items).toEqual([]);
    await env.api().post('/api/items').send({ name: 'Towel' }).expect(201);
  }, 20000);

  it('concurrent changes are all stored', async () => {
    await Promise.all(
      Array.from({ length: 20 }, (_, i) =>
        env
          .api()
          .post('/api/items')
          .send({ name: `n${i}` })
          .expect(201),
      ),
    );
    expect((await env.db.snapshot()).items).toHaveLength(20);
  });

  it.fails("#177: saving another topic's photos keeps a photo that was just uploaded", async () => {
    const [a, b] = await topics();
    const imageId = await upload();
    // another save lands between the upload and the save that puts the photo into topic A
    await env.api().patch(`/api/guide-topics/${b}`).send({ photos: [] }).expect(200);
    await env
      .api()
      .patch(`/api/guide-topics/${a}`)
      .send({ photos: [{ imageId, caption: '', w: 8, h: 8 }] })
      .expect(200);
    await env.api().get(`/api/guide-images/${imageId}`).expect(200);
  });
});
