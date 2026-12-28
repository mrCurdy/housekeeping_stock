import { addDays, backupSchema, createStockMath, formatDate, todayLocal } from '@app/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { setup, type TestEnv } from './helpers';

/** H07: input validation of every route's body, params and query. */

const today = formatDate(todayLocal());

let env: TestEnv;
let item: string;
let group: string;
let location: string;
let room: string;

beforeAll(async () => {
  env = await setup();
  const post = async (path: string, body: object) =>
    (await env.api().post(`/api${path}`).send(body).expect(201)).body.id as string;
  item = await post('/items', { name: 'Towel' });
  group = await post('/groups', { name: 'Double' });
  location = await post('/locations', { name: 'Store' });
  room = await post('/rooms', { number: '101' });
});
afterAll(() => env.cleanup());

const data = async () => (await env.api().get('/api/data?full=1').expect(200)).body;

type Method = 'post' | 'put' | 'patch' | 'delete';
/** Every route that reads a body (login and link: harden.login, harden.qr); `:x` = an id. */
const bodyRoutes = (x: string, date = today): [Method, string][] => [
  ['post', '/items'],
  ['patch', `/items/${x}`],
  ['post', '/groups'],
  ['patch', `/groups/${x}`],
  ['post', '/locations'],
  ['patch', `/locations/${x}`],
  ['put', '/stock-cards/order'],
  ['patch', '/settings'],
  ['post', '/tasks'],
  ['put', '/tasks/order'],
  ['patch', `/tasks/${x}`],
  ['post', '/task-groups'],
  ['put', '/task-groups/order'],
  ['patch', `/task-groups/${x}`],
  ['patch', `/records/${x}/${date}`],
  ['put', `/departures/${x}/${date}`],
  ['put', `/counts/${date}/${x}/${x}`],
  ['put', `/checks/${date}/${x}`],
  ['put', `/notes/${date}`],
  ['post', '/rooms'],
  ['patch', `/rooms/${x}`],
  ['put', `/rooms/${x}/units/${x}`],
  ['post', `/rooms/${x}/cleanings`],
  ['post', `/rooms/${x}/notes`],
  ['patch', `/room-notes/${x}`],
  ['post', '/room-units'],
  ['put', '/room-units/order'],
  ['patch', `/room-units/${x}`],
  ['post', '/room-unit-groups'],
  ['put', '/room-unit-groups/order'],
  ['patch', `/room-unit-groups/${x}`],
  ['post', '/room-types'],
  ['put', '/room-types/order'],
  ['patch', `/room-types/${x}`],
  ['post', '/room-statuses'],
  ['put', '/room-statuses/order'],
  ['patch', `/room-statuses/${x}`],
  ['put', '/auth/pins'],
  ['post', '/team/members'],
  ['put', '/team/members/order'],
  ['patch', `/team/members/${x}`],
  ['put', `/team/members/${x}/pin`],
  ['post', '/team/templates'],
  ['put', '/team/templates/order'],
  ['patch', `/team/templates/${x}`],
  ['post', `/team/days/${date}/tasks`],
  ['patch', `/team/days/${date}/tasks/minutes`],
  ['patch', `/team/days/${date}/tasks/${x}`],
  ['put', `/team/days/${date}/tasks/${x}/done`],
  ['post', '/team/day-templates'],
  ['patch', `/team/day-templates/${x}`],
  ['post', `/team/days/${date}/apply-template`],
  ['put', `/team/schedule/${x}/${date}`],
  ['post', '/guides'],
  ['put', '/guides/order'],
  ['patch', `/guides/${x}`],
  ['put', `/guides/${x}/topics/order`],
  ['post', `/guides/${x}/topics`],
  ['patch', `/guide-topics/${x}`],
  ['post', '/guide-images'],
];

/** Every field name the schemas know, each with a value of the wrong type. */
const wrongTypes = JSON.stringify(
  Object.fromEntries(
    (
      'name title description from group ids move order saluteText cleanGreenDays cleanYellowDays ' +
      'rolePermissions teamLevels c i m mc d value done item text number type note status by date ' +
      'color role pin archived salute minutes points special single everyDays guideTopicId lang ' +
      'templateId memberId index count roomId hours fromDate photos checklist minor full thumb w h'
    )
      .split(' ')
      .map((k) => [k, [{}]]),
  ),
);

describe('bad input', () => {
  const send = (method: Method, path: string, body: string) =>
    env.api()[method](`/api${path}`).set('Content-Type', 'application/json').send(body);

  it('a wrong-typed, array, string, null or overflowing body is 400 and stores nothing', async () => {
    const before = await data();
    const bad: string[] = [];
    for (const [method, path] of bodyRoutes('nope'))
      for (const body of [wrongTypes, '[]', '"x"', 'null']) {
        const res = await send(method, path, body);
        if (res.status !== 400) bad.push(`${method} ${path} ${body.slice(0, 20)} -> ${res.status}`);
      }
    expect(bad).toEqual([]);
    expect(await data()).toEqual(before);
  });

  it('a number that overflows to Infinity is 400', async () => {
    await send('patch', `/records/${item}/${today}`, '{"i":1e999}').expect(400);
    await send('put', `/departures/${group}/${today}`, '{"d":1e999}').expect(400);
    await send('put', `/counts/${today}/${location}/${item}`, '{"value":1e999}').expect(400);
  });

  it('a date param of the wrong shape is 400', async () => {
    for (const date of ['today', '2026-1-1', '2026-01-01x', '20260101', '10000-01-01', '__proto__'])
      await env.api().put(`/api/notes/${date}`).send({ text: 'x' }).expect(400);
  });

  it('unknown, prototype-named and very long ids are 400 or 404 and store nothing', async () => {
    const valid = {
      name: 'N',
      d: 1,
      value: 1,
      done: true,
      i: 1,
      number: '7',
      status: 's',
      by: 'b',
      date: today,
      text: 't',
      title: 'T',
      pin: '7777',
      hours: 1,
      from: today,
      memberId: null,
      roomId: null,
      templateId: 'nope',
    };
    const before = await data();
    const bad: string[] = [];
    for (const id of ['nope', '__proto__', 'constructor', 'x'.repeat(5000)])
      for (const [method, path] of bodyRoutes(id)) {
        if (!path.includes(id)) continue;
        const res = await env.api()[method](`/api${path}`).send(valid);
        if (![400, 404].includes(res.status))
          bad.push(`${method} ${path.slice(0, 60)} -> ${res.status}`);
      }
    expect(bad).toEqual([]);
    expect(await data()).toEqual(before);
  });

  it('huge strings and fractional or out-of-range whole numbers are refused', async () => {
    const long = 'x'.repeat(100_000);
    const api = env.api();
    await api.post('/api/items').send({ name: long }).expect(400);
    await api.put(`/api/notes/${today}`).send({ text: long }).expect(400);
    await api.post('/api/rooms').send({ number: long }).expect(400);
    for (const cleanGreenDays of [-1, 1.5, 3651, 'NaN'])
      await api.patch('/api/settings').send({ cleanGreenDays }).expect(400);
    await api.put(`/api/departures/${group}/${today}`).send({ d: -1 }).expect(400);
    await api.put(`/api/counts/${today}/${location}/${item}`).send({ value: -1 }).expect(400);
  });

  it('a repeated or repeated-key query is harmless', async () => {
    for (const q of ['full=1&full=1', 'full[a]=1', 'full=__proto__'])
      await env.api().get(`/api/data?${q}`).expect(200);
  });

  it('extra fields are dropped and repeated ids in an order do not duplicate rows', async () => {
    const api = env.api();
    const res = await api
      .patch(`/api/items/${item}`)
      .send({ id: 'hijack', pos: 99, name: 'Sheet' })
      .expect(200);
    expect(res.body).toEqual({ id: item, name: 'Sheet', multipliers: {} });
    const order = await api
      .put('/api/room-types/order')
      .send({ ids: ['nope', 'nope'] })
      .expect(200);
    expect(order.body).toEqual([]);
  });
});

describe('defects', () => {
  it('#159: a date that is not in the calendar is 400', async () => {
    const api = env.api();
    const res = [
      await api.put(`/api/counts/2026-11-31/${location}/${item}`).send({ value: 7 }),
      await api.patch(`/api/records/${item}/2026-99-99`).send({ i: 1 }),
      await api.post(`/api/rooms/${room}/cleanings`).send({ date: '0000-00-00', by: 'x' }),
      await api.put(`/api/notes/2025-02-29`).send({ text: 'x' }),
      await api.put(`/api/notes/0999-01-01`).send({ text: 'x' }),
    ];
    expect(res.map((r) => r.status)).toEqual([400, 400, 400, 400, 400]);
    await api.put('/api/notes/2028-02-29').send({ text: 'leap' }).expect(200);
  });

  it('#159: an accepted count never makes a later total 0', async () => {
    const api = env.api();
    await api.put(`/api/counts/2026-11-20/${location}/${item}`).send({ value: 10 }).expect(200);
    await api.put(`/api/counts/2026-11-31/${location}/${item}`).send({ value: 10 });
    const math = createStockMath((await data()) as never, { minDateStr: '2026-11-01' });
    expect(math.calculateTotal(item, '2026-12-01')).toBe(10);
  });

  it('#159: a restore drops impossible dates without losing the rest', () => {
    const task = { id: 't', title: 'Task' };
    const parsed = backupSchema.parse({
      items: [{ id: 'i', name: 'Towel' }],
      rooms: [{ id: 'r', number: '1' }],
      records: { i: { '2026-11-30': { i: 1 }, '2026-11-31': { i: 2 } } },
      groupRecords: { g: { '2026-11-30': { d: 1 }, '2026-99-99': { d: 2 } } },
      counts: { '2026-11-20': { l: { i: 10 } }, '2026-11-31': { l: { i: 3 } } },
      cleanings: {
        r: [
          { date: '2026-11-20', by: 'x' },
          { date: '0000-00-00', by: 'x' },
        ],
      },
      team: {
        members: [],
        templates: [],
        days: { '2026-11-20': [task], '2026-11-31': [{ ...task, id: 'u' }] },
        schedule: {},
      },
    });
    expect(Object.keys(parsed.records.i!)).toEqual(['2026-11-30']);
    expect(Object.keys(parsed.groupRecords.g!)).toEqual(['2026-11-30']);
    expect(Object.keys(parsed.counts)).toEqual(['2026-11-20']);
    expect(parsed.team?.days['2026-11-20']).toHaveLength(1);
    expect(parsed.cleanings.r?.map((c) => c.date)).toContain('2026-11-20');
  });

  it('#160: stock figures far in the future are 400', async () => {
    const api = env.api();
    const res = [
      await api.put(`/api/counts/9999-12-31/${location}/${item}`).send({ value: 1 }),
      await api.patch(`/api/records/${item}/9999-12-31`).send({ i: 1 }),
      await api.put(`/api/departures/${group}/9999-12-31`).send({ d: 1 }),
    ];
    expect(res.map((r) => r.status)).toEqual([400, 400, 400]);
  });

  it('#160: departures planned as far ahead as the app selects are accepted', async () => {
    const api = env.api();
    const ahead = (n: number) => formatDate(addDays(todayLocal(), n));
    await api
      .put(`/api/departures/${group}/${ahead(7)}`)
      .send({ d: 2 })
      .expect(200);
    await api
      .put(`/api/departures/${group}/${ahead(10)}`)
      .send({ d: 2 })
      .expect(400);
  });

  it('#161: a multiplier for a group that does not exist is not stored', async () => {
    await env
      .api()
      .patch(`/api/items/${item}`)
      .send({ multipliers: { nope: 5 } });
    const stored = (await data()).items.find((i: { id: string }) => i.id === item);
    expect(stored.multipliers).toEqual({});
  });

  it('#174: a restore drops multipliers for groups that do not exist', async () => {
    const backup = await data();
    const towel = backup.items.find((i: { id: string }) => i.id === item);
    towel.multipliers = { [group]: 2, nope: 5 };
    await env.api().post('/api/restore').send(backup).expect(200);
    const stored = (await data()).items.find((i: { id: string }) => i.id === item);
    expect(stored.multipliers).toEqual({ [group]: 2 });
  });
});
