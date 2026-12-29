import { join } from 'node:path';
import Database from 'better-sqlite3';
import { formatDate, todayLocal } from '@app/shared';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { setup } from './helpers';

type Env = Awaited<ReturnType<typeof setup>>;
const today = formatDate(todayLocal());

describe('H15 rooms: unknown ids, leftovers and parallel calls', () => {
  let env: Env;
  beforeEach(async () => {
    env = await setup();
  });
  afterEach(() => env.cleanup());

  const post = async (path: string, body: object) =>
    (await env.api().post(`/api${path}`).send(body).expect(201)).body.id as string;
  /** Row counts straight from the file: GET /data would hide orphans. */
  const rows = (sql: string) => {
    const db = new Database(join(env.dir, 'stock.db'), { readonly: true });
    const n = (db.prepare(sql).get() as { n: number }).n;
    db.close();
    return n;
  };
  /** A room of a type with a red unit, a cleaning and a note. */
  const furnished = async () => {
    const type = await post('/room-types', { name: 'Double' });
    const unit = await post('/room-units', { name: 'Bed' });
    const room = await post('/rooms', { number: '101', type });
    await env
      .api()
      .put(`/api/rooms/${room}/units/${unit}`)
      .send({ status: 'fix', by: 'Ann', note: 'torn' })
      .expect(200);
    await env
      .api()
      .post(`/api/rooms/${room}/cleanings`)
      .send({ date: today, by: 'Ann', note: 'done' })
      .expect(201);
    return { type, unit, room };
  };

  it('deleting a room, unit, status or type leaves no rows behind; a repeat is 404', async () => {
    const { type, unit, room } = await furnished();
    const gone = async (path: string) => {
      await env.api().delete(`/api${path}`).expect(204);
      await env.api().delete(`/api${path}`).expect(404);
    };
    await gone('/room-statuses/fix');
    expect(rows('SELECT COUNT(*) n FROM unit_status')).toBe(0);
    await env
      .api()
      .put(`/api/rooms/${room}/units/${unit}`)
      .send({ status: 'attention', by: 'Ann' })
      .expect(200);
    await gone(`/room-units/${unit}`);
    expect(rows('SELECT COUNT(*) n FROM unit_status')).toBe(0);
    await gone(`/room-types/${type}`);
    expect(rows('SELECT COUNT(*) n FROM rooms WHERE type_id IS NOT NULL')).toBe(0);
    await gone(`/rooms/${room}`);
    for (const table of ['rooms', 'cleanings', 'room_notes']) {
      expect(rows(`SELECT COUNT(*) n FROM ${table}`)).toBe(0);
    }
  });

  it('unknown ids are 404 and store nothing', async () => {
    const { unit, room } = await furnished();
    const api = env.api();
    const status = { status: 'fix', by: 'Ann' };
    await api.put(`/api/rooms/nope/units/${unit}`).send(status).expect(404);
    await api.put(`/api/rooms/${room}/units/nope`).send(status).expect(404);
    await api
      .put(`/api/rooms/${room}/units/${unit}`)
      .send({ status: 'nope', by: 'Ann' })
      .expect(404);
    await api.post('/api/rooms/nope/cleanings').send({ date: today, by: 'Ann' }).expect(404);
    await api.post('/api/rooms/nope/notes').send({ by: 'Ann', text: 'x' }).expect(404);
    await api.patch(`/api/rooms/${room}`).send({ number: '102', type: 'nope' }).expect(404);
    await api.patch('/api/room-notes/nope').send({ text: 'x' }).expect(404);
    await api.delete('/api/room-notes/nope').expect(404);
    await api.patch('/api/room-units/nope').send({ name: 'x' }).expect(404);
    await api.patch('/api/room-unit-groups/nope').send({ name: 'x' }).expect(404);
    await api.patch('/api/room-statuses/nope').send({ name: 'x' }).expect(404);
    await api.delete('/api/room-unit-groups/nope').expect(404);
    expect(rows("SELECT COUNT(*) n FROM rooms WHERE number = '101'")).toBe(1);
    expect(rows('SELECT COUNT(*) n FROM unit_status')).toBe(1);
    expect(rows('SELECT COUNT(*) n FROM cleanings')).toBe(1);
  });

  it('blank and odd input is 400 and stores nothing', async () => {
    const { unit, room } = await furnished();
    const api = env.api();
    await api.post('/api/rooms').send({ number: '   ' }).expect(400);
    await api
      .post('/api/rooms')
      .send({ number: 'x'.repeat(21) })
      .expect(400);
    await api.put(`/api/rooms/${room}/units/${unit}`).send({ status: 'fix', by: ' ' }).expect(400);
    await api.post(`/api/rooms/${room}/notes`).send({ by: 'Ann', text: '  ' }).expect(400);
    await api
      .post(`/api/rooms/${room}/cleanings`)
      .send({ date: '2026-02-30', by: 'Ann' })
      .expect(400);
    await api.post('/api/room-statuses').send({ name: 'x', color: '#fff' }).expect(400);
    expect(rows('SELECT COUNT(*) n FROM rooms')).toBe(1);
    expect(rows('SELECT COUNT(*) n FROM cleanings')).toBe(1);
  });

  it('parallel creates of one number: one 201, the rest 409', async () => {
    const results = await Promise.all(
      [0, 1, 2, 3].map(() => env.api().post('/api/rooms').send({ number: '7' })),
    );
    expect(results.map((r) => r.status).sort()).toEqual([201, 409, 409, 409]);
  });

  it('a done cleaning task of a deleted room can still be undone and copied', async () => {
    const room = await post('/rooms', { number: '101' });
    const api = env.api();
    const base = `/api/team/days/${today}/tasks`;
    const task = (await api.post(base).send({ templateId: 'tpl-general-cleaning' }).expect(201))
      .body;
    await api.patch(`${base}/${task.id}`).send({ roomId: room }).expect(200);
    await api.put(`${base}/${task.id}/done`).send({ done: true }).expect(200);
    await api.delete(`/api/rooms/${room}`).expect(204);
    await api.post(`/api/team/days/${today}/copy-to-next`).type('json').expect(200);
    await api.put(`${base}/${task.id}/done`).send({ done: false }).expect(200);
    await api.put(`${base}/${task.id}/done`).send({ done: true }).expect(409);
    expect(rows('SELECT COUNT(*) n FROM cleanings')).toBe(0);
    await api.get('/api/data').expect(200);
  });
});
