import { addDays, CHECKLIST_DAYS, formatDate, todayLocal } from '@app/shared';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { setup, type TestEnv } from './helpers';

const day = (n: number) => formatDate(addDays(todayLocal(), n));

describe('H14 checklist: ticks, history and leftovers', () => {
  let env: TestEnv;
  beforeEach(async () => {
    env = await setup();
  });
  afterEach(() => env.cleanup());

  const data = async () => (await env.api().get('/api/data').expect(200)).body;
  const create = async (name: string, from: string, group?: string) =>
    (await env.api().post('/api/tasks').send({ name, from, group }).expect(201)).body.id as string;
  const tick = (date: string, id: string, body: object = { done: true }) =>
    env.api().put(`/api/checks/${date}/${id}`).send(body);

  it('a task is ticked only on the days it is on the list', async () => {
    const id = await create('Beds', day(0));
    await tick(day(-1), id).expect(404);
    await env
      .api()
      .delete(`/api/tasks/${id}/${day(2)}`)
      .expect(204);
    await tick(day(2), id).expect(404);
    await tick(day(0), 'nope').expect(404);
    await tick(day(0), encodeURIComponent(`${id}#abc`)).expect(404);
    expect((await data()).checks).toEqual({});
  });

  it('ticking again keeps the first time; unticking the last leaves no empty day', async () => {
    const id = await create('Beds', day(0));
    const first = (await tick(day(0), id).expect(200)).body[id];
    await new Promise((r) => setTimeout(r, 5));
    expect((await tick(day(0), id).expect(200)).body[id]).toBe(first);
    await tick(day(0), id, { done: false }).expect(200);
    await tick(day(0), id, { done: false }).expect(200);
    expect((await data()).checks).toEqual({});
  });

  it('parallel ticks of one day are all kept', async () => {
    const ids = [await create('a', day(0)), await create('b', day(0)), await create('c', day(0))];
    await Promise.all(ids.map((id) => tick(day(0), id).expect(200)));
    expect(Object.keys((await data()).checks[day(0)]).sort()).toEqual([...ids].sort());
  });

  it('removing from a day drops the task and line ticks from that day on only', async () => {
    const id = await create('Beds', day(-2));
    const other = await create('Bins', day(-2));
    for (const d of [day(-1), day(0)]) {
      await tick(d, id);
      await tick(d, id, { done: true, item: 'abc' });
      await tick(d, other);
    }
    await env
      .api()
      .delete(`/api/tasks/${id}/${day(0)}`)
      .expect(204);
    await env
      .api()
      .delete(`/api/tasks/${id}/${day(0)}`)
      .expect(204);
    const { checks, tasks } = await data();
    expect(Object.keys(checks[day(-1)]).sort()).toEqual([id, `${id}#abc`, other].sort());
    expect(Object.keys(checks[day(0)])).toEqual([other]);
    expect(tasks.find((t: { id: string }) => t.id === id).removed).toBe(day(0));
  });

  it('a tick or note older than the kept days is not stored', async () => {
    const old = day(-CHECKLIST_DAYS - 1);
    const id = await create('Beds', old);
    await tick(old, id).expect(200);
    await env.api().put(`/api/notes/${old}`).send({ text: 'x' }).expect(200);
    await env
      .api()
      .put(`/api/notes/${day(0)}`)
      .send({ text: '  \n ' })
      .expect(200);
    const { checks, notes } = await data();
    expect(checks).toEqual({});
    expect(notes).toEqual({});
  });

  it('a deleted group hands its tasks, removed ones too, to another group', async () => {
    const group = (await env.api().post('/api/task-groups').send({ name: 'Late' }).expect(201)).body
      .id;
    const id = await create('Beds', day(-3), group);
    await env
      .api()
      .delete(`/api/tasks/${id}/${day(0)}`)
      .expect(204);
    await env.api().delete(`/api/task-groups/${group}`).expect(204);
    await env.api().delete(`/api/task-groups/${group}`).expect(404);
    const { tasks, taskGroups } = await data();
    expect(taskGroups).toHaveLength(1);
    expect(tasks[0].group).toBe(taskGroups[0].id);
  });
});
