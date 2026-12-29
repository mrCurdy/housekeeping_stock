import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ADMIN_PIN, setup, type TestEnv } from './helpers';

/** H06: the HTTP surface (headers, CORS, CSRF, body parsing, errors, unknown routes, SPA). */

const json = 'application/json';
const bigBroken = `{"a":"${'x'.repeat(2 * 1024 * 1024)}"`;
const tooBig = `{"a":"${'x'.repeat(21 * 1024 * 1024)}"}`;

describe('api', () => {
  let env: TestEnv;
  beforeAll(async () => {
    env = await setup();
  });
  afterAll(() => env.cleanup());

  it('CORS: only CLIENT_URL origins are echoed, never with credentials', async () => {
    const evil = await env.request().get('/api/health').set('Origin', 'http://evil.example');
    expect(evil.headers['access-control-allow-origin']).toBeUndefined();
    const own = await env.request().get('/api/health').set('Origin', 'http://localhost:5173');
    expect(own.headers['access-control-allow-origin']).toBe('http://localhost:5173');
    const pre = await env
      .request()
      .options('/api/restore')
      .set('Origin', 'http://evil.example')
      .set('Access-Control-Request-Method', 'POST');
    expect(pre.headers['access-control-allow-origin']).toBeUndefined();
    expect(pre.headers['access-control-allow-credentials']).toBeUndefined();
  });

  it('the session cookie is HttpOnly, SameSite=Lax and works over plain http', async () => {
    const res = await env.request().post('/api/auth/login').send({ pin: ADMIN_PIN });
    const cookie = String(res.headers['set-cookie']);
    expect(cookie).toMatch(/HttpOnly/);
    expect(cookie).toMatch(/SameSite=Lax/);
    expect(cookie).not.toMatch(/Secure/);
  });

  it('a form or text body is not read: a POST that is not JSON answers 415 (#131)', async () => {
    for (const path of ['/api/restore', '/api/items', '/api/team/members'])
      for (const type of ['application/x-www-form-urlencoded', 'text/plain'])
        await env.api().post(path).set('Content-Type', type).send('name=x&pin=5555').expect(415);
    await env
      .request()
      .post('/api/auth/login')
      .set('Content-Type', 'text/plain')
      .send(`{"pin":"${ADMIN_PIN}"}`)
      .expect(415);
  });

  it('a gzip body is limited by its inflated size', async () => {
    const res = await env
      .api()
      .post('/api/restore')
      .set('Content-Type', json)
      .set('Content-Encoding', 'gzip')
      .serialize((b: unknown) => b as string)
      .send(gzipSync(tooBig) as unknown as string);
    expect(res.status).not.toBe(200);
  });

  it('unknown routes and methods answer JSON, 401 without a session', async () => {
    await env.request().get('/api/nope').expect(401);
    for (const res of [
      await env.api().get('/api/nope'),
      await env.api().put('/api/health'),
      await env.api().get('/api/restore'),
    ]) {
      expect(res.status).toBe(404);
      expect(res.body.error.code).toBe('NOT_FOUND');
    }
  });

  it('#129: a client mistake in the request is a 4xx, not a 500', async () => {
    const statuses = [
      (await env.api().post('/api/restore').set('Content-Type', json).send(tooBig)).status,
      (await env.api().post('/api/items').set('Content-Type', `${json}; charset=latin9`).send('{}'))
        .status,
      (
        await env
          .api()
          .post('/api/items')
          .set('Content-Type', json)
          .set('Content-Encoding', 'compress')
          .send('{}')
      ).status,
      (await env.api().delete('/api/items/%E0%A4%A')).status,
    ];
    expect(statuses).toEqual([413, 415, 415, 400]);

    const big = await env.api().post('/api/restore').set('Content-Type', json).send(tooBig);
    expect(big.body).toEqual({
      error: { message: 'Request is too large', code: 'PAYLOAD_TOO_LARGE' },
    });
    const url = await env.api().delete('/api/items/%E0%A4%A');
    expect(url.body).toEqual({ error: { message: 'Bad request', code: 'BAD_REQUEST' } });
  });

  it('#130: a request without a session does not get a large body parsed', async () => {
    const res = await env.request().post('/api/restore').set('Content-Type', json).send(bigBroken);
    // 400 "Invalid JSON body" shows the 2 MB were read and parsed before the session check
    expect([401, 413]).toContain(res.status);
  });

  it('#175: an ended session sending more than 10 kB gets 401', async () => {
    const res = await env.request().post('/api/auth/login').send({ pin: ADMIN_PIN }).expect(200);
    const cookie = String(res.headers['set-cookie']).split(';')[0]!;
    await env.request().post('/api/auth/logout').type('json').set('Cookie', cookie).expect(204);
    for (const stale of [cookie, 'session=expired']) {
      const big = () => env.request().post('/api/restore').set('Cookie', stale);
      await big().set('Content-Type', json).send(bigBroken).expect(401);
    }
    // The public login routes still say what is wrong
    for (const path of ['/api/auth/login', '/api/auth/link'])
      await env.request().post(path).set('Content-Type', json).send(bigBroken).expect(413);
  });

  it('a signed-in admin can still send a backup of several MB', async () => {
    const backup = (await env.api().get('/api/data?full=1')).body;
    await env
      .api()
      .post('/api/restore')
      .send({ ...backup, padding: 'x'.repeat(2 * 1024 * 1024) })
      .expect(200);
  });

  it('#131: a form post from another page on the same host cannot replace the QR code', async () => {
    const admin = await env.login(ADMIN_PIN);
    const { token } = (await admin.post('/api/auth/qr').type('json').expect(201)).body;
    // What `<form method=post action=http://host:3000/api/auth/qr>` on http://host:81 sends:
    // SameSite=Lax includes the cookie, as both are the same site.
    await admin
      .post('/api/auth/qr')
      .set('Origin', 'http://host:81')
      .set('Content-Type', 'application/x-www-form-urlencoded')
      .send('');
    await env.request().post('/api/auth/link').send({ token }).expect(200);
  });

  it('#131: every POST needs a JSON content type, whatever a form or no-CORS fetch can send', async () => {
    const admin = await env.login(ADMIN_PIN);
    const types = [
      null,
      'application/x-www-form-urlencoded',
      'multipart/form-data; boundary=x',
      'text/plain;a=application/json',
    ];
    for (const type of types)
      for (const path of [
        '/api/auth/qr',
        '/api/auth/logout',
        '/api/team/days/2026-01-01/copy-to-next',
      ]) {
        const req = admin.post(path);
        const res = await (type ? req.set('Content-Type', type).send('') : req);
        expect([path, type, res.status]).toEqual([path, type, 415]);
        expect(res.body.error.message).toMatch(/reload/i);
      }
    // still signed in; the app's bodyless request works, and DELETE (never a form) needs no header
    await admin.post('/api/auth/qr').set('Content-Type', 'application/json').expect(201);
    await admin.delete('/api/auth/qr').expect(204);
    await admin
      .post('/api/auth/logout')
      .set('Content-Type', 'application/json; charset=utf-8')
      .expect(204);
  });
});

describe('production on a plain-http LAN', () => {
  let env: TestEnv;
  beforeAll(async () => {
    const extra: NodeJS.ProcessEnv = { NODE_ENV: 'production', LOG_LEVEL: 'silent' };
    // `before` runs ahead of loadConfig, so it can still add the client build's path
    env = await setup((dir) => {
      extra.CLIENT_DIST = join(dir, 'dist');
      mkdirSync(join(extra.CLIENT_DIST, 'assets'), { recursive: true });
      writeFileSync(join(extra.CLIENT_DIST, 'index.html'), '<!doctype html><title>Fomka</title>');
      writeFileSync(join(extra.CLIENT_DIST, 'assets', 'app.js'), '//');
    }, extra);
  });
  afterAll(() => env.cleanup());

  it('a printed QR link loads the app: nothing forces https or another host', async () => {
    for (const url of ['/?key=abc', '/counter?key=abc']) {
      const res = await env.request().get(url).set('Host', 'hotel-pc:3000');
      expect(res.status).toBe(200);
      expect(res.text).toContain('Fomka');
      expect(res.headers.location).toBeUndefined();
      expect(res.headers['strict-transport-security']).toBeUndefined();
      expect(res.headers['content-security-policy']).not.toContain('upgrade-insecure-requests');
      expect(res.headers['referrer-policy']).toBe('no-referrer');
      expect(res.headers['cache-control']).toBe('no-cache');
    }
  });

  it('security headers on pages, assets, api answers and 404s', async () => {
    for (const res of [
      await env.request().get('/'),
      await env.request().get('/assets/app.js'),
      await env.request().get('/api/health'),
      await env.request().post('/nope'),
    ]) {
      const csp = res.headers['content-security-policy'];
      expect(csp).toMatch(/default-src '(self|none)'/);
      expect(res.headers['x-content-type-options']).toBe('nosniff');
      expect(res.headers['x-powered-by']).toBeUndefined();
    }
    const csp = (await env.request().get('/')).headers['content-security-policy'];
    expect(csp).toContain("script-src 'self';");
    expect(csp).toContain("frame-ancestors 'self'");
    expect(csp).toContain("form-action 'self'");
    expect(csp).toContain("object-src 'none'");
  });

  it('assets are immutable; /api never falls back to the page', async () => {
    const asset = await env.request().get('/assets/app.js');
    expect(asset.headers['cache-control']).toContain('immutable');
    const api = await env.request().get('/api/nope');
    expect(api.status).toBe(401);
    expect(api.headers['content-type']).toContain(json);
  });
});
