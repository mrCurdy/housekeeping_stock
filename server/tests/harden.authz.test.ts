/** H04: the authorization matrix, every route × every kind of login. */
import { can, type Permission, type Role, type RolePermissions } from '@app/shared';
import express from 'express';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app';
import { createContext } from '../src/context';
import { loadConfig } from '../src/config';
import { HOUSEKEEPER_PIN, RECEPTION_PIN, setup, type TestEnv } from './helpers';

type Method = 'get' | 'post' | 'put' | 'patch' | 'delete';
/** public · login (any session) · a permission · member · member with `guides` */
type Guard = 'public' | 'login' | 'member' | 'member+guides' | Permission;

const D = '2026-01-05';
const routes = (guard: Guard, ...list: string[]) => list.map((r) => [r, guard] as const);
/** The master lists with add / reorder / rename / delete. */
const list = (path: string) => [
  `POST ${path}`,
  `PUT ${path}/order`,
  `PATCH ${path}/:id`,
  `DELETE ${path}/:id`,
];

/** A new route must be added here with its guard, or the first test fails. */
const MATRIX = new Map<string, Guard>([
  ...routes('public', 'GET /health', 'POST /auth/login', 'POST /auth/link', 'POST /auth/logout'),
  ...routes('login', 'GET /auth/me', 'GET /data'),
  ...routes('pins', 'PUT /auth/pins', 'GET /auth/default-pins'),
  ...routes('qr', 'GET /auth/qr', 'POST /auth/qr', 'DELETE /auth/qr'),
  ...routes('restore', 'POST /restore'),
  ...routes('daily', 'PATCH /records/:itemId/:date', 'PUT /departures/:groupId/:date'),
  ...routes('count', 'PUT /counts/:date/:locationId/:itemId'),
  ...routes('checklist', 'PUT /checks/:date/:taskId', 'PUT /notes/:date'),
  ...routes('cleaning', 'POST /rooms/:id/cleanings', 'POST /rooms/:id/notes'),
  ...routes(
    'setup',
    'POST /items',
    'PATCH /items/:id',
    'DELETE /items/:id',
    'POST /groups',
    'PATCH /groups/:id',
    'DELETE /groups/:id',
    'POST /locations',
    'PATCH /locations/:id',
    'DELETE /locations/:id',
    'PUT /stock-cards/order',
    'PATCH /settings',
    'POST /rooms',
    'PATCH /rooms/:id',
    'DELETE /rooms/:id',
    'PUT /rooms/:id/units/:unitId',
    'DELETE /rooms/:id/cleanings',
    'PATCH /room-notes/:id',
    'DELETE /room-notes/:id',
    ...list('/room-types'),
    ...list('/room-unit-groups'),
    ...list('/room-units'),
    ...list('/room-statuses'),
  ),
  ...routes(
    'tasks',
    'POST /tasks',
    'PUT /tasks/order',
    'PATCH /tasks/:id',
    'DELETE /tasks/:id/:date',
    ...list('/task-groups'),
  ),
  ...routes('guides', 'GET /guides', 'GET /guide-images/:id'),
  ...routes(
    'guidesEdit',
    ...list('/guides'),
    'PUT /guides/:id/topics/order',
    'POST /guides/:id/topics',
    'PATCH /guide-topics/:id',
    'DELETE /guide-topics/:id',
    'POST /guide-images',
  ),
  ...routes(
    'team',
    ...list('/team/members'),
    'PUT /team/members/:id/pin',
    ...list('/team/templates'),
    'POST /team/days/:date/tasks',
    'POST /team/days/:date/copy-to-next',
    'POST /team/day-templates',
    'PATCH /team/day-templates/:id',
    'DELETE /team/day-templates/:id',
    'POST /team/days/:date/apply-template',
    'PATCH /team/days/:date/tasks/minutes',
    'PATCH /team/days/:date/tasks/:id',
    'PUT /team/days/:date/tasks/:id/done',
    'DELETE /team/days/:date/tasks/:id',
    'PUT /team/schedule/:memberId/:date',
  ),
  ...routes(
    'member',
    'GET /me/day',
    'PUT /me/look',
    'PUT /me/tasks/:id/done',
    'POST /me/tasks/:id/note',
  ),
  ...routes('member+guides', 'GET /me/guide-reads', 'PUT /me/guide-reads/:topicId'),
]);

/** Every route `createApp` registers, read from the routers themselves. */
function registeredRoutes(): string[] {
  type Layer = { path: string; child?: object; route?: { methods: Record<string, boolean> } };
  const layers = new Map<object, Layer[]>();
  const add = (router: object, layer: Layer) =>
    layers.set(router, [...(layers.get(router) ?? []), layer]);
  const proto = express.Router.prototype as unknown as {
    use: (this: object, ...args: unknown[]) => unknown;
    route: (this: object, path: string) => { methods: Record<string, boolean> };
  };
  const { use, route } = proto;
  const useSpy = vi.spyOn(proto, 'use').mockImplementation(function (this: object, ...args) {
    const path = typeof args[0] === 'string' ? args[0] : '/';
    for (const child of args) {
      if (typeof child === 'function') add(this, { path, child });
    }
    return use.apply(this, args);
  });
  const routeSpy = vi.spyOn(proto, 'route').mockImplementation(function (this: object, path) {
    const made = route.call(this, path);
    add(this, { path, route: made });
    return made;
  });
  try {
    const config = loadConfig({ NODE_ENV: 'test', SQLITE_PATH: ':memory:' });
    const app = createApp(createContext(config, {} as never));
    const out: string[] = [];
    const walk = (router: object, prefix: string) => {
      for (const l of layers.get(router) ?? []) {
        const path = `${prefix}${l.path}`.replace(/\/+/g, '/').replace(/(.)\/$/, '$1');
        if (l.route) {
          for (const m of Object.keys(l.route.methods)) out.push(`${m.toUpperCase()} ${path}`);
        } else if (l.child) walk(l.child, path);
      }
    };
    walk((app as unknown as { router: object }).router, '/');
    return out.map((r) => r.replace(' /api', ' '));
  } finally {
    useSpy.mockRestore();
    routeSpy.mockRestore();
  }
}

const url = (pattern: string) => `/api${pattern.replace(':date', D).replace(/:\w+/g, 'x')}`;

type Who = 'none' | 'housekeeper' | 'reception' | 'member' | 'qr' | 'admin';
// admin last: its POST/DELETE /auth/qr ends the QR session
const WHO: Who[] = ['none', 'housekeeper', 'reception', 'member', 'qr', 'admin'];
const ROLE: Record<Exclude<Who, 'none'>, Role> = {
  housekeeper: 'housekeeper',
  reception: 'reception',
  member: 'housekeeper',
  qr: 'housekeeper',
  admin: 'admin',
};

describe('authorization matrix', () => {
  let env: TestEnv;

  beforeEach(async () => {
    env = await setup();
  });
  afterEach(async () => {
    await env.cleanup();
  });

  const agents = async () => {
    await env.api().post('/api/team/members').send({ name: 'Anna', pin: '2001' }).expect(201);
    const { token } = (await env.api().post('/api/auth/qr').type('json').expect(201)).body;
    const qr = env.agent();
    await qr.post('/api/auth/link').send({ token }).expect(200);
    return {
      none: env.agent(),
      housekeeper: await env.login(HOUSEKEEPER_PIN),
      reception: await env.login(RECEPTION_PIN),
      member: await env.login('2001'),
      qr,
      admin: env.api(),
    };
  };

  /** Sends every route as every login; returns the answers that don't fit the matrix. */
  const wrongAnswers = async (perms?: RolePermissions) => {
    const all = await agents();
    if (perms) {
      await env.api().patch('/api/settings').send({ rolePermissions: perms }).expect(200);
    }
    const settings = { ...(perms && { rolePermissions: perms }) };
    const wrong: string[] = [];
    for (const who of WHO) {
      for (const [key, guard] of MATRIX) {
        if (key === 'POST /auth/logout') continue;
        const [method, pattern] = key.split(' ') as [string, string];
        const res = await all[who][method.toLowerCase() as Method](url(pattern)).send({});
        let expected: 401 | 403 | 'allowed' = 'allowed';
        if (guard !== 'public') {
          if (who === 'none') expected = 401;
          else if (guard === 'member') expected = who === 'member' ? 'allowed' : 403;
          else if (guard === 'member+guides') {
            expected = who === 'member' && can('housekeeper', 'guides', settings) ? 'allowed' : 403;
          } else if (guard !== 'login') {
            expected = can(ROLE[who], guard, settings) ? 'allowed' : 403;
          }
        }
        const ok =
          expected === 'allowed'
            ? res.status !== 403 && res.status < 500 && (guard === 'public' || res.status !== 401)
            : res.status === expected;
        if (!ok) wrong.push(`${who} ${key}: ${res.status}, expected ${expected}`);
      }
    }
    return wrong;
  };

  it('the matrix lists every registered route (a new one needs a guard here)', () => {
    expect(registeredRoutes().sort()).toEqual([...MATRIX.keys()].sort());
  });

  it('default role permissions', async () => {
    expect(await wrongAnswers()).toEqual([]);
  });

  it('every staff permission given to both staff roles opens only the staff routes', async () => {
    const every = ['daily', 'checklist', 'count', 'cleaning', 'guides'] as const;
    expect(await wrongAnswers({ housekeeper: [...every], reception: [...every] })).toEqual([]);
  });

  it('every staff permission taken away closes them, for QR and members too', async () => {
    expect(await wrongAnswers({ housekeeper: [], reception: [] })).toEqual([]);
  });

  it('logout answers 204 for anyone and ends only the own session', async () => {
    const all = await agents();
    await all.none.post('/api/auth/logout').type('json').expect(204);
    await all.member.post('/api/auth/logout').type('json').expect(204);
    await all.member.get('/api/auth/me').expect(401);
    await all.housekeeper.get('/api/auth/me').expect(200);
    await all.qr.get('/api/auth/me').expect(200);
  });

  it('method and path variants do not get around a guard', async () => {
    const h = await env.login(HOUSEKEEPER_PIN);
    // the same database, so a session-less request is answered as the real app would
    const config = loadConfig({ NODE_ENV: 'test', SQLITE_PATH: ':memory:' });
    const app = createApp(createContext(config, env.db));
    const anon = () => request(app);
    for (const path of ['/API/ITEMS', '/api/items/', '/api/Items/']) {
      await h.post(path).send({ name: 'x' }).expect(403);
      await anon().post(path).send({ name: 'x' }).expect(401);
    }
    await h.post('/api//items').send({ name: 'x' }).expect(404);
    await h.post('/api/%69tems').send({ name: 'x' }).expect(404);
    await h.post('/api/items%2F').send({ name: 'x' }).expect(404);
    await h.post('/api/items').set('X-HTTP-Method-Override', 'GET').send({}).expect(403);
    await anon().head('/api/data').expect(401);
    await anon().head('/api/guides').expect(401);
    await anon().get('/api/auth/nope').expect(401);
    await anon().get('/api/data').set('Cookie', 'sm_session=j:{"a":1}').expect(401);
    await anon().get('/api/data').set('Authorization', 'Bearer x').expect(401);
    // OPTIONS is answered by CORS before any route runs: no body, nothing changed
    const options = await anon().options('/api/data').expect(204);
    expect(options.text).toBe('');
    expect((await env.db.snapshot({})).items).toEqual([]);
  });

  it('a restore cannot give a staff role an admin-only permission (it is dropped from the list)', async () => {
    const h = await env.login(HOUSEKEEPER_PIN);
    const backup = (await env.api().get('/api/data').expect(200)).body;
    backup.settings.rolePermissions = {
      housekeeper: ['restore', 'team', 'setup', 'pins'],
      reception: [],
    };
    const restored = (await env.api().post('/api/restore').send(backup).expect(200)).body;
    // Not the defaults: those could give back access the admin had removed (#178)
    expect(restored.settings.rolePermissions).toEqual({ housekeeper: [], reception: [] });
    await h.post('/api/restore').send(backup).expect(403);
    await h.post('/api/items').send({ name: 'x' }).expect(403);
    expect((await h.get('/api/data').expect(200)).body.team).toBeUndefined();
  });
});
