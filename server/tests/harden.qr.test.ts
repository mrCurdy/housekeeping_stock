import { join } from 'node:path';
import Database from 'better-sqlite3';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { hashToken } from '../src/auth/sessions';
import { setup, HOUSEKEEPER_PIN, RECEPTION_PIN, type TestEnv } from './helpers';

describe('hardening: QR login', () => {
  let env: TestEnv;

  beforeEach(async () => {
    env = await setup();
  });
  afterEach(async () => {
    await env.cleanup();
  });

  const make = async () =>
    (await env.api().post('/api/auth/qr').type('json').expect(201)).body.token as string;
  // The server's own SQLite library: a second copy in one process would break its file locks
  const rows = (sql: string) => {
    const raw = new Database(join(env.dir, 'stock.db'));
    try {
      return raw.prepare(sql).all() as Record<string, unknown>[];
    } finally {
      raw.close();
    }
  };
  const linkSessions = () => rows('SELECT * FROM sessions WHERE link_id IS NOT NULL');

  it('the token is 32 random bytes; one row holds only its hash', async () => {
    const tokens = [await make(), await make(), await make()];
    expect(new Set(tokens).size).toBe(3);
    for (const t of tokens) expect(Buffer.from(t, 'base64url')).toHaveLength(32);
    const links = rows('SELECT * FROM qr_links');
    expect(links).toHaveLength(1);
    expect(links[0]?.token_hash).toBe(hashToken(tokens[2]!));
    expect(JSON.stringify(links)).not.toContain(tokens[2]);
  });

  it('one token logs in many phones; a remake removes their session rows', async () => {
    const token = await make();
    for (let i = 0; i < 3; i++) {
      await env.request().post('/api/auth/link').send({ token }).expect(200);
    }
    expect(linkSessions()).toHaveLength(3);
    await make();
    expect(linkSessions()).toHaveLength(0);
  });

  it('odd link bodies and methods open no session and do not echo the input', async () => {
    const token = await make();
    const marker = 'zz-secret-zz';
    const bodies: [object, number][] = [
      [{ token: 12345 }, 400],
      [{ token: [token] }, 400],
      [{ token: { $ne: marker } }, 400],
      [{ token: '' }, 400],
      [{ token: marker.repeat(50) }, 400],
      [{ token: `${token} ` }, 401],
      [{ token: token.toUpperCase() }, 401],
      [{ token: hashToken(token) }, 401],
      [{ token: `' OR 1=1 --` }, 401],
    ];
    for (const [body, status] of bodies) {
      const res = await env.request().post('/api/auth/link').send(body).expect(status);
      expect(res.headers['set-cookie']).toBeUndefined();
      expect(res.text).not.toContain(marker);
      expect(res.text).not.toContain(token);
    }
    expect(linkSessions()).toHaveLength(0);
  });

  it('the token is taken only from a JSON body, never from the query', async () => {
    const token = await make();
    await env.request().post('/api/auth/link').type('form').send({ token }).expect(415);
    await env.request().get(`/api/auth/link?token=${token}`).expect(401);
    await env.request().post(`/api/auth/link?token=${token}`).type('json').expect(400);
    expect(linkSessions()).toHaveLength(0);
  });

  it('wrong QR tokens use up the same limit as wrong PINs', async () => {
    const token = await make();
    const phone = env.request;
    for (let i = 0; i < 10; i++) {
      await phone().post('/api/auth/link').send({ token: 'nope' }).expect(401);
    }
    await phone().post('/api/auth/link').send({ token }).expect(429);
    await phone().post('/api/auth/login').send({ pin: HOUSEKEEPER_PIN }).expect(429);
  });

  it('only the admin manages the code: no session, staff, member and QR logins', async () => {
    await env.api().post('/api/team/members').send({ name: 'Anna', pin: '2001' }).expect(201);
    const token = await make();
    const qr = env.agent();
    await qr.post('/api/auth/link').send({ token }).expect(200);
    const others = [await env.login(RECEPTION_PIN), await env.login('2001'), qr];
    for (const agent of others) {
      await agent.get('/api/auth/qr').expect(403);
      await agent.post('/api/auth/qr').type('json').expect(403);
      await agent.delete('/api/auth/qr').expect(403);
    }
    await env.request().get('/api/auth/qr').expect(401);
    await env.request().delete('/api/auth/qr').expect(401);
    await env
      .api()
      .patch('/api/settings')
      .send({ rolePermissions: { housekeeper: ['qr'], reception: [] } })
      .expect(400);
    await env.request().post('/api/auth/link').send({ token }).expect(200);
  });

  it('a QR login is no member; its logout leaves the code and other phones alone', async () => {
    const token = await make();
    const a = env.agent();
    const b = env.agent();
    await a.post('/api/auth/link').send({ token }).expect(200);
    await b.post('/api/auth/link').send({ token }).expect(200);
    await a.get('/api/me/day').expect(403);
    await a.post('/api/auth/logout').type('json').expect(204);
    await a.get('/api/data').expect(401);
    await b.get('/api/data').expect(200);
    await env.agent().post('/api/auth/link').send({ token }).expect(200);
  });

  it('a wrong token keeps the session the device already had', async () => {
    await make();
    const phone = await env.login(HOUSEKEEPER_PIN);
    await phone.post('/api/auth/link').send({ token: 'nope' }).expect(401);
    await phone.get('/api/data').expect(200);
  });

  it('parallel remakes leave exactly one working code', async () => {
    const made = await Promise.all([1, 2, 3, 4].map(() => make()));
    const statuses = [];
    for (const token of made) {
      statuses.push((await env.request().post('/api/auth/link').send({ token })).status);
    }
    expect(statuses.filter((s) => s === 200)).toHaveLength(1);
    expect(rows('SELECT * FROM qr_links')).toHaveLength(1);
  });

  it('a link racing a revoke leaves no session behind', async () => {
    const token = await make();
    await Promise.all([
      ...[1, 2, 3].map(() => env.request().post('/api/auth/link').send({ token })),
      env.api().delete('/api/auth/qr'),
      ...[1, 2, 3].map(() => env.request().post('/api/auth/link').send({ token })),
    ]);
    expect(linkSessions()).toHaveLength(0);
  });

  it('a restore keeps the printed code working', async () => {
    await env.api().post('/api/items').send({ name: 'Towel' }).expect(201);
    const token = await make();
    const backup = (await env.api().get('/api/data?full=1').expect(200)).body;
    await env.api().post('/api/restore').send(backup).expect(200);
    await env.request().post('/api/auth/link').send({ token }).expect(200);
  });

  it('the page address is not passed on as a referrer', async () => {
    const res = await env.request().get('/api/health').expect(200);
    expect(res.headers['referrer-policy']).toBe('no-referrer');
  });
});
