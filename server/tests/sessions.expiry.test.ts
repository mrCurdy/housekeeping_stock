import { join } from 'node:path';
import Database from 'better-sqlite3';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { HOUSEKEEPER_PIN, RECEPTION_PIN, setup, type TestEnv } from './helpers';

const DAY = 24 * 60 * 60 * 1000;

/** #126: a session ends on the server a year after it was opened; the QR link never does. */
describe('session expiry', () => {
  let env: TestEnv;

  beforeEach(async () => {
    env = await setup();
  });
  afterEach(async () => {
    await env.cleanup();
  });

  const sql = <T>(run: (db: Database.Database) => T) => {
    const db = new Database(join(env.dir, 'stock.db'));
    try {
      return run(db);
    } finally {
      db.close();
    }
  };
  /** Makes every stored session (and QR link) `days` old. */
  const age = (days: number) => {
    const createdAt = new Date(Date.now() - days * DAY).toISOString();
    sql((db) => {
      db.prepare('UPDATE sessions SET created_at = ?').run(createdAt);
      db.prepare('UPDATE qr_links SET created_at = ?').run(createdAt);
    });
  };
  const sessionCount = () =>
    sql((db) => db.prepare('SELECT COUNT(*) FROM sessions').pluck().get() as number);

  const roleLogin = async () => {
    const phone = env.agent();
    await phone.post('/api/auth/login').send({ pin: RECEPTION_PIN }).expect(200);
    return phone;
  };
  const memberLogin = async () => {
    await env.api().post('/api/team/members').send({ name: 'Anna', pin: '2001' }).expect(201);
    const phone = env.agent();
    await phone.post('/api/auth/login').send({ pin: '2001' }).expect(200);
    return phone;
  };
  const qrToken = async () => {
    const res = await env.api().post('/api/auth/qr').type('json').expect(201);
    return (res.body as { token: string }).token;
  };
  const qrLogin = async () => {
    const token = await qrToken();
    const phone = env.agent();
    await phone.post('/api/auth/link').send({ token }).expect(200);
    return phone;
  };

  it.each([
    ['role', roleLogin],
    ['member', memberLogin],
    ['QR', qrLogin],
  ])('a %s session works after 364 days and is removed after 365', async (_name, login) => {
    const phone = await login();
    const rows = sessionCount();

    age(364);
    await phone.get('/api/auth/me').expect(200);
    await phone.get('/api/data').expect(200);

    age(366);
    await phone.get('/api/data').expect(401);
    await phone.get('/api/auth/me').expect(401);
    expect(sessionCount()).toBe(rows - 1);
  });

  it('the QR link does not expire: the same code logs in again', async () => {
    const token = await qrToken();
    const phone = env.agent();
    await phone.post('/api/auth/link').send({ token }).expect(200);

    age(3000);
    await phone.get('/api/data').expect(401);
    await phone.post('/api/auth/link').send({ token }).expect(200);
    await phone.get('/api/data').expect(200);
  });

  it('a fresh PIN login is not affected by an expired one', async () => {
    const old = env.agent();
    await old.post('/api/auth/login').send({ pin: HOUSEKEEPER_PIN }).expect(200);
    age(400);
    const fresh = env.agent();
    await fresh.post('/api/auth/login').send({ pin: HOUSEKEEPER_PIN }).expect(200);
    await fresh.get('/api/data').expect(200);
    await old.get('/api/data').expect(401);
  });
});
