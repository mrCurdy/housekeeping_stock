import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { request as httpRequest } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pino } from 'pino';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { formatDate, todayLocal } from '@app/shared';
import { createApp } from '../src/app';
import { loadConfig } from '../src/config';
import { createContext } from '../src/context';
import { logger } from '../src/lib/logger';
import { HOUSEKEEPER_PIN, RECEPTION_PIN, setup, type TestEnv } from './helpers';

const today = formatDate(todayLocal());
const ANNA_PIN = '4321';
const BERTA_PIN = '5678';

let env: TestEnv;
let anna: string;
let berta: string;
let bertaTask: string;

beforeAll(async () => {
  env = await setup();
  const member = async (name: string, pin: string) =>
    (await env.api().post('/api/team/members').send({ name, pin }).expect(201)).body;
  const a = await member('Anna', ANNA_PIN);
  const b = await member('Berta', BERTA_PIN);
  expect(Object.keys(a).sort()).not.toContain('pin');
  anna = a.id;
  berta = b.id;
  await env.api().put(`/api/team/schedule/${berta}/${today}`).send({ hours: 7.5 }).expect(200);
  const room = (await env.api().post('/api/rooms').send({ number: '101' }).expect(201)).body;
  const task = async (memberId: string) =>
    (
      await env
        .api()
        .post(`/api/team/days/${today}/tasks`)
        .send({ templateId: 'tpl-general-cleaning', memberId })
        .expect(201)
    ).body;
  bertaTask = (await task(berta)).id;
  await env
    .api()
    .patch(`/api/team/days/${today}/tasks/${bertaTask}`)
    .send({ roomId: room.id })
    .expect(200);
});

afterAll(async () => {
  await env.cleanup();
});

/** Nothing auth-related (hashes, tokens, PINs, sessions, look) may appear in a dataset answer. */
const SECRET_KEYS = /"(pin|pinHash|pin_hash|hash|salt|token|sessions|sessionHash|pins|qr)"/i;

describe('GET /data by login', () => {
  const staff: [string, string][] = [
    ['housekeeper', HOUSEKEEPER_PIN],
    ['reception', RECEPTION_PIN],
    ['member', ANNA_PIN],
  ];

  it.each(staff)('%s gets no team, schedule or credentials, also with ?full=1', async (_n, pin) => {
    const agent = await env.login(pin);
    for (const url of ['/api/data', '/api/data?full=1', '/api/data?full=1&full=1']) {
      const res = await agent.get(url).expect(200);
      expect(res.body).not.toHaveProperty('team');
      expect(res.text).not.toContain('Berta');
      expect(res.text).not.toMatch(SECRET_KEYS);
      expect(res.headers['cache-control']).toBe('no-store');
    }
  });

  it('admin gets the team, still without credentials', async () => {
    const res = await env.api().get('/api/data?full=1').expect(200);
    expect(res.body.team.members).toHaveLength(2);
    expect(res.text).not.toMatch(SECRET_KEYS);
  });

  it('GET /auth/me of a member names only that member', async () => {
    const res = await (await env.login(ANNA_PIN)).get('/api/auth/me').expect(200);
    expect(res.body).toEqual({ role: 'housekeeper', member: { id: anna, name: 'Anna' } });
  });
});

describe("another member's data", () => {
  it("a note on another member's task → 404 and nothing is written", async () => {
    const agent = await env.login(ANNA_PIN);
    await agent.put(`/api/me/tasks/${bertaTask}/done`).send({ done: true }).expect(404);
    await agent.post(`/api/me/tasks/${bertaTask}/note`).send({ text: 'x' }).expect(404);
    const day = await agent.get(`/api/me/day?memberId=${berta}`).expect(200);
    expect(day.body.member.id).toBe(anna);
    expect(day.body.tasks).toEqual([]);
    const data = (await env.api().get('/api/data').expect(200)).body;
    expect(data.roomNotes).toEqual({});
  });
});

describe('public and error answers', () => {
  it('/health holds only build and liveness facts', async () => {
    const res = await env.request().get('/api/health').expect(200);
    expect(Object.keys(res.body).sort()).toEqual(
      ['builtAt', 'commit', 'db', 'status', 'timeZone', 'uptimeSec'].sort(),
    );
  });

  it('error bodies carry no stack, path or SQL', async () => {
    const answers = [
      await env.request().post('/api/auth/login').type('json').send('{"pin":'),
      await env.request().post('/api/auth/login').type('json; charset=nope').send('{}'),
      await env.request().get('/api/nothing'),
      await env.api().get('/api/nothing'),
      await env.api().delete('/api/items/%E0%A4%A'),
      await env.api().patch('/api/records/nope/not-a-date').send({}),
      await env.api().post('/api/rooms').send({ number: 5 }),
      await env.api().post('/api/restore').send({ items: 'x' }),
      await env.api().get('/api/guide-images/..%2F..%2Fstock.db'),
    ];
    for (const res of answers) {
      expect(res.status).toBeGreaterThanOrEqual(400);
      expect(Object.keys(res.body)).toEqual(['error']);
      expect(res.text).not.toMatch(/node_modules|\bat \/|\/server\/src|SQLITE|SELECT /i);
    }
  });
});

/** Log lines without pino's own numbers, where a short PIN can turn up by chance (#155). */
const logged = (lines: string[]) =>
  lines
    .map((line) => {
      const { time, pid, hostname, responseTime, ...rest } = JSON.parse(line);
      return JSON.stringify(rest);
    })
    .join('\n');

describe('request logs', () => {
  it('the PIN check skips timestamps but still sees a logged PIN', () => {
    const line = (extra: object) =>
      JSON.stringify({ time: 1_798_769_876_000, pid: 9876, responseTime: 9876, ...extra });
    expect(logged([line({ msg: 'request completed' })])).not.toContain('9876');
    expect(logged([line({ msg: 'PIN 9876' })])).toContain('9876');
    expect(logged([line({ body: '{"pin":"9876"' })])).toContain('9876');
  });

  it('never contain a PIN, a cookie or a request body', async () => {
    const lines: string[] = [];
    const stream = pino.symbols.streamSym;
    const target = logger as unknown as Record<symbol, unknown>;
    const before = { stream: target[stream], level: logger.level };
    target[stream] = { write: (line: string) => lines.push(line) };
    logger.level = 'trace';
    // A timestamp that happens to hold the PIN sent below is no leak (#155)
    const clock = vi.spyOn(Date, 'now').mockReturnValue(1_798_769_876_000);
    try {
      const config = loadConfig({
        NODE_ENV: 'development',
        SQLITE_PATH: join(env.dir, 'stock.db'),
        JSON_DB_PATH: join(env.dir, 'db.json'),
      });
      const app = createApp(createContext(config, env.db));
      const request = (await import('supertest')).default;
      const agent = request.agent(app);
      const login = await agent.post('/api/auth/login').send({ pin: ANNA_PIN }).expect(200);
      const cookie = String(login.headers['set-cookie']).split(';')[0]!.split('=')[1]!;
      await agent.put('/api/me/look').send({ theme: 'bad-secret-body' }).expect(400);
      await agent.post('/api/auth/link').send({ token: 'qr-secret-token' });
      await agent.post('/api/auth/login').type('json').send('{"pin":"9876"').expect(400);
      await agent.post('/api/auth/login').type('json; charset=nope').send('{"pin":"9876"}');
      const log = logged(lines);
      expect(log).toContain('/api/auth/login');
      expect(log).not.toContain(cookie);
      expect(log).not.toContain('"pin"');
      expect(log).not.toContain('9876');
      expect(log).not.toContain('qr-secret-token');
      expect(log).not.toContain('bad-secret-body');
    } finally {
      clock.mockRestore();
      target[stream] = before.stream;
      logger.level = before.level;
    }
  });
});

describe('production static files', () => {
  it('serve only the client build: no database, snapshot or file outside it', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'stock-static-'));
    mkdirSync(join(dir, 'dist', 'assets'), { recursive: true });
    mkdirSync(join(dir, 'backups'));
    writeFileSync(join(dir, 'dist', 'index.html'), '<!doctype html>INDEX');
    writeFileSync(join(dir, 'dist', '.hidden'), 'TOPSECRET');
    writeFileSync(join(dir, 'stock.db'), 'TOPSECRET');
    writeFileSync(join(dir, 'backups', `db-${today}.json`), 'TOPSECRET');
    const config = loadConfig({ NODE_ENV: 'production', CLIENT_DIST: join(dir, 'dist') });
    const server = createApp(createContext(config, env.db)).listen(0);
    const { port } = server.address() as AddressInfo;
    /** The path goes on the wire as written (no client-side `..` normalising). */
    const get = (path: string) =>
      new Promise<string>((done, fail) => {
        httpRequest({ port, path }, (res) => {
          let body = '';
          res.on('data', (c) => (body += c));
          res.on('end', () => done(body));
        })
          .on('error', fail)
          .end();
      });
    try {
      expect(await get('/index.html')).toContain('INDEX');
      for (const path of [
        '/stock.db',
        `/backups/db-${today}.json`,
        `/data/backups/db-${today}.json`,
        '/../stock.db',
        '/%2e%2e/stock.db',
        '/..%2fstock.db',
        '/..%5cstock.db',
        '/assets/../../stock.db',
        '/assets/..%2f..%2fstock.db',
        '/assets/%2e%2e%2f%2e%2e%2fstock.db',
        '/%00/../stock.db',
        '/.hidden',
      ])
        expect(await get(path), path).not.toContain('TOPSECRET');
    } finally {
      server.close();
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
