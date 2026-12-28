import {
  createStockMath,
  DEFAULT_CLEAN_DAYS,
  DEFAULT_SALUTE_TEXT,
  formatDate,
  todayLocal,
  type Group,
  type Item,
  type Location,
  type StockData,
} from '@app/shared';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { setup, type TestEnv } from './helpers';

/** H12: stock items, departure groups, count rooms, stock card order, settings, names. */
describe('setup (H12)', () => {
  let env: TestEnv;
  const today = formatDate(todayLocal());

  beforeEach(async () => {
    env = await setup();
  });
  afterEach(() => env.cleanup());

  const post = async <T>(path: string, body: object) =>
    (await env.api().post(path).send(body).expect(201)).body as T;
  const data = async () => (await env.api().get('/api/data').expect(200)).body as StockData;
  const total = (d: StockData, id: string) =>
    createStockMath(d, { minDateStr: today }).calculateTotal(id, today);

  /** Two items, a group used by both, a room; a departure and a count today. */
  async function filled() {
    const towel = await post<Item>('/api/items', { name: 'Towel' });
    const soap = await post<Item>('/api/items', { name: 'Soap' });
    const group = await post<Group>('/api/groups', { name: 'DOUBLE' });
    const room = await post<Location>('/api/locations', { name: '1 level' });
    for (const item of [towel, soap]) {
      await env
        .api()
        .patch(`/api/items/${item.id}`)
        .send({ multipliers: { [group.id]: 2 } })
        .expect(200);
    }
    await env.api().put(`/api/departures/${group.id}/${today}`).send({ d: 3 }).expect(200);
    await env.api().put(`/api/counts/${today}/${room.id}/${towel.id}`).send({ value: 9 });
    await env.api().patch(`/api/records/${soap.id}/${today}`).send({ i: 10 }).expect(200);
    return { towel, soap, group, room };
  }

  it('deleting an item removes its records, counts and multipliers, not the others', async () => {
    const { towel, soap, group, room } = await filled();
    await env.api().delete(`/api/items/${towel.id}`).expect(204);
    const d = await data();
    expect(d.items.map((i) => i.id)).toEqual([soap.id]);
    expect(d.items[0]!.multipliers).toEqual({ [group.id]: 2 });
    expect(d.records[towel.id]).toBeUndefined();
    expect(d.counts).toEqual({});
    expect(total(d, soap.id)).toBe(4);
    await env.api().delete(`/api/items/${towel.id}`).expect(404);
    await env.api().patch(`/api/items/${towel.id}`).send({ name: 'x' }).expect(404);
    await env
      .api()
      .put(`/api/counts/${today}/${room.id}/${towel.id}`)
      .send({ value: 1 })
      .expect(404);
    await env.api().patch(`/api/records/${towel.id}/${today}`).send({ i: 1 }).expect(404);
  });

  it('deleting a group recalculates the stock without its departures', async () => {
    const { soap, group } = await filled();
    expect(total(await data(), soap.id)).toBe(4);
    await env.api().delete(`/api/groups/${group.id}`).expect(204);
    const d = await data();
    expect(total(d, soap.id)).toBe(10);
    expect(d.groupRecords).toEqual({});
    await env.api().delete(`/api/groups/${group.id}`).expect(404);
    await env.api().patch(`/api/groups/${group.id}`).send({ name: 'x' }).expect(404);
    await env.api().put(`/api/departures/${group.id}/${today}`).send({ d: 1 }).expect(404);
  });

  it('deleting a count room keeps its counts in the total and takes no new ones', async () => {
    const { towel, room } = await filled();
    await env.api().delete(`/api/locations/${room.id}`).expect(204);
    expect(total(await data(), towel.id)).toBe(9);
    await env
      .api()
      .put(`/api/counts/${today}/${room.id}/${towel.id}`)
      .send({ value: 1 })
      .expect(404);
    await env.api().delete(`/api/locations/${room.id}`).expect(404);
  });

  it('renames only the sent language; groups and count rooms have one name', async () => {
    const { towel, group, room } = await filled();
    const patch = (path: string, body: object) => env.api().patch(path).send(body);
    const res = await patch(`/api/items/${towel.id}`, { name: 'Rätik', lang: 'et' }).expect(200);
    expect(res.body).toMatchObject({ name: 'Towel', names: { et: 'Rätik' } });
    const cleared = await patch(`/api/items/${towel.id}`, { name: '  ', lang: 'et' }).expect(200);
    expect(cleared.body).not.toHaveProperty('names');
    await patch(`/api/items/${towel.id}`, { name: 'X', lang: 'fi' }).expect(400);
    await patch(`/api/items/${towel.id}`, { name: 'x'.repeat(101) }).expect(400);
    for (const path of [`/api/groups/${group.id}`, `/api/locations/${room.id}`]) {
      const named = await patch(path, { name: ' Uus ', lang: 'et' }).expect(200);
      expect(named.body).toEqual({ id: expect.any(String), name: 'Uus' });
    }
    expect((await data()).items[0]).toMatchObject({ name: 'Towel' });
  });

  it('a rejected item patch changes nothing', async () => {
    const { towel, group } = await filled();
    await env
      .api()
      .patch(`/api/items/${towel.id}`)
      .send({ name: 'Changed', multipliers: { [group.id]: -1 } })
      .expect(400);
    expect((await data()).items[0]).toMatchObject({
      name: 'Towel',
      multipliers: { [group.id]: 2 },
    });
  });

  it('keeps each card once, filling in the missing ones', async () => {
    const put = (order: unknown) => env.api().put('/api/stock-cards/order').send({ order });
    await put(['overview', 'overview']).expect(200);
    expect((await data()).stockCards).toEqual(['overview', 'departures', 'items']);
    await put(['nope']).expect(400);
    await put('overview').expect(400);
    expect((await data()).stockCards).toEqual(['overview', 'departures', 'items']);
  });

  it('PATCH /settings changes only the sent settings', async () => {
    const patch = (body: object) => env.api().patch('/api/settings').send(body);
    await patch({ saluteText: 'Hurraa', cleanGreenDays: 3, cleanYellowDays: 9 }).expect(200);
    expect((await patch({}).expect(200)).body).toEqual({
      saluteText: 'Hurraa',
      cleanGreenDays: 3,
      cleanYellowDays: 9,
    });
  });

  it.fails('#182: settings equal to the defaults are not stored', async () => {
    const res = await env
      .api()
      .patch('/api/settings')
      .send({
        saluteText: DEFAULT_SALUTE_TEXT,
        cleanGreenDays: DEFAULT_CLEAN_DAYS.green,
        cleanYellowDays: DEFAULT_CLEAN_DAYS.yellow,
      })
      .expect(200);
    expect(res.body).toEqual({});
  });
});
