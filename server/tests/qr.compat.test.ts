import { createHash } from 'node:crypto';
import { join } from 'node:path';
import Database from 'better-sqlite3';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { migrations } from '../src/db/sqlite/migrations';
import { setup, type TestEnv } from './helpers';

/**
 * A QR code printed long ago must keep working after an update. These tests pin the stored format
 * (SHA-256 hex of the token in qr_links) without using the app's own helpers to write it, so a
 * change to hashing, the table or a migration that drops the row fails here.
 */
const TOKEN = 'Zk3vQ9xP-7aLm2Nf_R8tYc4WbH6sJd1GuE5oTiKqXwA';
const CREATED_AT = '2023-03-14T09:26:53.589Z';

/** A database as the first version left it: the initial schema only, with one QR link. */
function oldDatabase(dir: string) {
  const sql = new Database(join(dir, 'stock.db'));
  const init = migrations[0]!;
  sql.exec(
    'CREATE TABLE _migrations (id INTEGER PRIMARY KEY, name TEXT NOT NULL, applied_at TEXT NOT NULL)',
  );
  sql.exec(init.sql);
  sql
    .prepare('INSERT INTO _migrations (id, name, applied_at) VALUES (?, ?, ?)')
    .run(init.id, init.name, CREATED_AT);
  sql
    .prepare('INSERT INTO qr_links (id, token_hash, created_at) VALUES (?, ?, ?)')
    .run('old-link', createHash('sha256').update(TOKEN).digest('hex'), CREATED_AT);
  sql.close();
}

describe('QR code made before an update', () => {
  let env: TestEnv;

  beforeEach(async () => {
    env = await setup(oldDatabase);
  });
  afterEach(async () => {
    await env.cleanup();
  });

  it('still logs a phone in as the housekeeper', async () => {
    const phone = env.agent();
    const res = await phone.post('/api/auth/link').send({ token: TOKEN }).expect(200);
    expect(res.body).toEqual({ role: 'housekeeper' });
    expect((await phone.get('/api/auth/me').expect(200)).body).toEqual({ role: 'housekeeper' });
    await phone.get('/api/data').expect(200);
  });

  it('is still shown to the admin as the active code, with its old date', async () => {
    expect((await env.api().get('/api/auth/qr').expect(200)).body).toEqual({
      active: true,
      createdAt: CREATED_AT,
    });
  });
});
