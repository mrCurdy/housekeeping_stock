import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ADMIN_PIN, HOUSEKEEPER_PIN, RECEPTION_PIN, setup, type TestEnv } from './helpers';

describe('H01: login and PINs', () => {
  let env: TestEnv;

  beforeEach(async () => {
    env = await setup();
  });
  afterEach(async () => {
    await env.cleanup();
  });

  const login = (body: unknown) =>
    env
      .request()
      .post('/api/auth/login')
      .send(body as object);

  it('odd login bodies are 400, open no session and do not echo the input', async () => {
    const bodies = [
      {},
      { pin: 1234 },
      { pin: ['1234'] },
      { pin: { toString: '1234' } },
      { pin: '1234\n' },
      { pin: ' 1234' },
      { pin: '١٢٣٤' },
      { pin: '9'.repeat(10_000) },
      [],
    ];
    for (const body of bodies) {
      const res = await login(body);
      expect(res.status, JSON.stringify(body).slice(0, 40)).toBe(400);
      expect(res.headers['set-cookie']).toBeUndefined();
      expect(JSON.stringify(res.body)).not.toContain('99999');
    }
  });

  it('parallel wrong guesses cannot exceed the limit', async () => {
    const statuses = await Promise.all(
      Array.from({ length: 30 }, () => login({ pin: '9999' }).then((r) => r.status)),
    );
    expect(statuses.filter((s) => s === 401)).toHaveLength(10);
    expect(statuses.filter((s) => s === 429)).toHaveLength(20);
  });

  it('successful logins neither count towards the limit nor reset it', async () => {
    for (let n = 0; n < 9; n++) await login({ pin: '9999' }).expect(401);
    for (let n = 0; n < 12; n++) await login({ pin: HOUSEKEEPER_PIN }).expect(200);
    await login({ pin: '9999' }).expect(401);
    await login({ pin: '9999' }).expect(429);
  });

  it('behind one proxy the limit is per client address (the last X-Forwarded-For hop)', async () => {
    await env.cleanup();
    env = await setup(undefined, { TRUST_PROXY_HOPS: '1' });
    const from = (xff: string, pin: string) => login({ pin }).set('X-Forwarded-For', xff);
    for (let n = 0; n < 10; n++) await from(`1.1.1.${n}, 203.0.113.7`, '9999').expect(401);
    await from('203.0.113.7', '9999').expect(429);
    await from('203.0.113.8', ADMIN_PIN).expect(200);
  });

  it('#117: a client without a proxy cannot reset the limit with X-Forwarded-For', async () => {
    // supertest connects straight to the app, like a LAN client on the published port
    const statuses: number[] = [];
    for (let n = 0; n < 11; n++)
      statuses.push(
        (await login({ pin: '9999' }).set('X-Forwarded-For', `198.51.100.${n}`)).status,
      );
    expect(statuses[10]).toBe(429);
  });

  it('member, QR and staff sessions cannot change a PIN', async () => {
    await env.api().post('/api/team/members').send({ name: 'Mari', pin: '5555' }).expect(201);
    const { token } = (await env.api().post('/api/auth/qr').type('json').expect(201)).body;
    const qr = env.agent();
    await qr.post('/api/auth/link').send({ token }).expect(200);
    for (const agent of [await env.login('5555'), qr, await env.login(RECEPTION_PIN)])
      await agent.put('/api/auth/pins').send({ role: 'admin', pin: '7777' }).expect(403);
    await env.request().put('/api/auth/pins').send({ role: 'admin', pin: '7777' }).expect(401);
    await login({ pin: '7777' }).expect(401);
  });

  it('PUT /pins rejects odd roles and PINs and returns no body on success', async () => {
    const put = (body: object) => env.api().put('/api/auth/pins').send(body);
    for (const role of ['__proto__', 'constructor', 'member', '', ['admin']])
      await put({ role, pin: '7777' }).expect(400);
    for (const pin of [7777, null, '77a7', '']) await put({ role: 'reception', pin }).expect(400);
    const res = await put({ role: 'reception', pin: '7777', extra: 1 }).expect(204);
    expect(res.text).toBe('');
  });

  const statusesOf = async (...requests: PromiseLike<{ status: number }>[]) =>
    (await Promise.all(requests)).map((r) => r.status).sort();

  it('#118: two roles cannot take the same PIN at the same time', async () => {
    const put = (role: string) => env.api().put('/api/auth/pins').send({ role, pin: '7777' });
    expect(await statusesOf(put('housekeeper'), put('reception'))).toEqual([204, 400]);
  });

  it('#118: two members cannot be created with the same PIN at the same time', async () => {
    const add = (name: string) => env.api().post('/api/team/members').send({ name, pin: '7777' });
    expect(await statusesOf(add('Mari'), add('Kati'))).toEqual([201, 400]);
  });

  it('#118: a role and a member cannot take the same PIN at the same time', async () => {
    const statuses = await statusesOf(
      env.api().post('/api/team/members').send({ name: 'Mari', pin: '7777' }),
      env.api().put('/api/auth/pins').send({ role: 'reception', pin: '7777' }),
    );
    expect(statuses).toContain(400);
    expect(statuses.filter((s) => s < 300)).toHaveLength(1);
  });
});
