import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { hashToken, SESSION_COOKIE } from '../src/auth/sessions';
import { loadConfig } from '../src/config';
import { createContext } from '../src/context';
import { ADMIN_PIN, HOUSEKEEPER_PIN, RECEPTION_PIN, setup, type TestEnv } from './helpers';

/** Hardening H02: sessions and cookies. */
describe('H02 sessions', () => {
  let env: TestEnv;

  beforeEach(async () => {
    env = await setup();
  });
  afterEach(async () => {
    await env.cleanup();
  });

  const loginCookie = async (pin: string) => {
    const res = await env.request().post('/api/auth/login').send({ pin }).expect(200);
    return String(res.headers['set-cookie']![0]);
  };
  const tokenOf = (cookie: string) => cookie.split(';')[0]!.split('=')[1]!;
  const me = (cookie: string) => env.request().get('/api/auth/me').set('Cookie', cookie);
  const sessionRows = () => {
    const db = new DatabaseSync(join(env.dir, 'stock.db'), { readOnly: true });
    const rows = db.prepare('SELECT token_hash AS hash, member_id FROM sessions').all();
    db.close();
    return rows as { hash: string; member_id: string | null }[];
  };
  const addMember = async (name: string, pin: string) =>
    (await env.api().post('/api/team/members').send({ name, pin }).expect(201)).body as {
      id: string;
    };

  it('cookie flags: HttpOnly, Lax, path /; no Secure or Domain over plain http', async () => {
    const cookie = await loginCookie(RECEPTION_PIN);
    expect(cookie).toMatch(/; Path=\/(;|$)/);
    expect(cookie).toMatch(/HttpOnly/);
    expect(cookie).toMatch(/SameSite=Lax/);
    expect(cookie).not.toMatch(/Secure|Domain=/);
  });

  it('cookie flags with HTTPS_ONLY: Secure on login and on the clearing cookie', async () => {
    const config = loadConfig({ NODE_ENV: 'test', HTTPS_ONLY: 'true' });
    const app = createApp(createContext(config, env.db));
    const res = await request(app).post('/api/auth/login').send({ pin: ADMIN_PIN }).expect(200);
    expect(String(res.headers['set-cookie'])).toMatch(/; Secure/);
    const out = await request(app).post('/api/auth/logout').type('json').expect(204);
    expect(String(out.headers['set-cookie'])).toMatch(/sm_session=;.*Secure/);
  });

  it('tokens are new on every login and only their SHA-256 is stored', async () => {
    const chosen = 'a'.repeat(43);
    const res = await env
      .request()
      .post('/api/auth/login')
      .set('Cookie', `${SESSION_COOKIE}=${chosen}`)
      .send({ pin: HOUSEKEEPER_PIN })
      .expect(200);
    const token = tokenOf(String(res.headers['set-cookie']![0]));
    expect(token).not.toBe(chosen);
    expect(token).not.toBe(tokenOf(await loginCookie(HOUSEKEEPER_PIN)));
    expect(Buffer.from(token, 'base64url')).toHaveLength(32);
    const hashes = sessionRows().map((r) => r.hash);
    expect(hashes).toContain(hashToken(token));
    expect(hashes).not.toContain(token);
  });

  it('forged and odd cookies are 401, never an error', async () => {
    const stored = hashToken(tokenOf(await loginCookie(ADMIN_PIN)));
    for (const value of [
      '',
      stored,
      'j:{"a":1}',
      'j:["x"]',
      's:abc.def',
      '%zz',
      "' OR 1=1 --",
      'a'.repeat(8000),
    ]) {
      const res = await me(`${SESSION_COOKIE}=${value}`);
      expect([value.slice(0, 20), res.status]).toEqual([value.slice(0, 20), 401]);
    }
  });

  it('logout deletes the row, clears the cookie, ends only that session and may repeat', async () => {
    const a = await loginCookie(HOUSEKEEPER_PIN);
    const b = await loginCookie(HOUSEKEEPER_PIN);
    const res = await env
      .request()
      .post('/api/auth/logout')
      .type('json')
      .set('Cookie', a)
      .expect(204);
    expect(String(res.headers['set-cookie'])).toMatch(/sm_session=;.*Expires=Thu, 01 Jan 1970/);
    await me(a).expect(401);
    await me(b).expect(200);
    expect(sessionRows().map((r) => r.hash)).not.toContain(hashToken(tokenOf(a)));
    await env.request().post('/api/auth/logout').type('json').set('Cookie', a).expect(204);
    await env.request().post('/api/auth/logout').type('json').expect(204);
    const both = await Promise.all(
      [1, 2].map(() => env.request().post('/api/auth/logout').type('json').set('Cookie', b)),
    );
    expect(both.map((r) => r.status)).toEqual([204, 204]);
    await me(b).expect(401);
  });

  it('opening a QR link ends the session the device already had', async () => {
    const { token } = (await env.api().post('/api/auth/qr').type('json').expect(201)).body;
    const old = await loginCookie(RECEPTION_PIN);
    await env.request().post('/api/auth/link').set('Cookie', old).send({ token }).expect(200);
    await me(old).expect(401);
  });

  it('member sessions end on archive, PIN change and delete, and their rows go', async () => {
    for (const [i, end] of (['archive', 'pin', 'delete'] as const).entries()) {
      const member = await addMember(end, `432${i}`);
      const cookie = await loginCookie(`432${i}`);
      await me(cookie).expect(200);
      const url = `/api/team/members/${member.id}`;
      if (end === 'archive') await env.api().patch(url).send({ archived: true }).expect(200);
      if (end === 'pin') await env.api().put(`${url}/pin`).send({ pin: '8765' }).expect(204);
      if (end === 'delete') await env.api().delete(url).expect(204);
      await me(cookie).expect(401);
      if (end === 'archive') await env.api().patch(url).send({ archived: false }).expect(200);
      await me(cookie).expect(401);
      expect(sessionRows().filter((r) => r.member_id === member.id)).toEqual([]);
    }
  });

  it('GET /me names the member and nothing secret', async () => {
    const member = await addMember('Mari', '4321');
    const res = await me(await loginCookie('4321')).expect(200);
    expect(res.body).toEqual({ role: 'housekeeper', member: { id: member.id, name: 'Mari' } });
  });

  it('PINs, sessions and QR tokens are in no dataset, backup or daily snapshot', async () => {
    await addMember('Mari', '4321');
    await loginCookie('4321');
    await env.api().post('/api/auth/qr').type('json').expect(201);
    await env.api().post('/api/items').send({ name: 'Towel' }).expect(201);
    const secrets = /scrypt|token_?hash|pinHash|member_pins|qr_?links|"sessions"/i;
    const data = (await env.api().get('/api/data?full=1').expect(200)).text;
    expect(data).not.toMatch(secrets);
    const dir = join(env.dir, 'backups');
    const files = readdirSync(dir);
    expect(files.length).toBeGreaterThan(0);
    for (const file of files) {
      const text = readFileSync(join(dir, file), 'utf8');
      expect(text).not.toMatch(secrets);
      for (const { hash } of sessionRows()) expect(text).not.toContain(hash);
    }
  });

  it('restore ignores auth keys and keeps the logins of members it brings back', async () => {
    await addMember('Mari', '4321');
    const member = await loginCookie('4321');
    const backup = (await env.api().get('/api/data?full=1').expect(200)).body;
    const injected = 'injected-token';
    await env
      .api()
      .post('/api/restore')
      .send({
        ...backup,
        sessions: [{ tokenHash: hashToken(injected), role: 'admin' }],
        pins: { admin: 'plain' },
        qr_links: [{ id: 'x', token_hash: hashToken(injected) }],
      })
      .expect(200);
    await me(`${SESSION_COOKIE}=${injected}`).expect(401);
    await env.request().post('/api/auth/link').send({ token: injected }).expect(401);
    await me(member).expect(200);
    await env.api().get('/api/data').expect(200);
    await loginCookie(ADMIN_PIN);
  });

  it('#127: restoring a member as archived ends their sessions, not their PIN', async () => {
    const mari = await addMember('Mari', '4321');
    const cookie = await loginCookie('4321');
    const url = `/api/team/members/${mari.id}`;
    await env.api().patch(url).send({ archived: true }).expect(200);
    const backup = (await env.api().get('/api/data?full=1').expect(200)).body;
    await env.api().patch(url).send({ archived: false }).expect(200);
    const live = await loginCookie('4321');
    await env.api().post('/api/restore').send(backup).expect(200);
    await me(live).expect(401);
    expect(sessionRows().filter((r) => r.member_id === mari.id)).toEqual([]);
    await env.api().patch(url).send({ archived: false }).expect(200);
    await me(live).expect(401);
    await me(cookie).expect(401);
    await me(await loginCookie('4321')).expect(200);
  });

  it('restoring a backup without the member ends their session for good', async () => {
    const backup = (await env.api().get('/api/data?full=1').expect(200)).body;
    const mari = await addMember('Mari', '4321');
    const cookie = await loginCookie('4321');
    await env
      .api()
      .post('/api/restore')
      .send({ ...backup, team: { members: [], templates: [], tasks: {}, schedule: {} } })
      .expect(200);
    await me(cookie).expect(401);
    expect(sessionRows().filter((r) => r.member_id === mari.id)).toEqual([]);
  });
});
