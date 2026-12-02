import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  CLEANING_TEMPLATE_ID,
  type TaskTemplate,
  type TeamDayTask,
  type TeamMember,
} from '@app/shared';
import { setup, type TestEnv } from './helpers';

describe('Team planning API: templates, day tasks, schedule', () => {
  let env: TestEnv;
  const D = '2026-12-02';

  beforeEach(async () => {
    env = await setup();
  });
  afterEach(async () => {
    await env.cleanup();
  });

  const addMember = async (name: string, pin: string) =>
    (await env.api().post('/api/team/members').send({ name, pin }).expect(201)).body as TeamMember;
  const addTemplate = async (title: string, minutes = 20) =>
    (
      await env
        .api()
        .post('/api/team/templates')
        .send({ title, minutes, points: minutes })
        .expect(201)
    ).body as TaskTemplate;
  const addTask = async (body: { templateId: string; memberId?: string; index?: number }) =>
    (await env.api().post(`/api/team/days/${D}/tasks`).send(body).expect(201)).body as TeamDayTask;
  const day = async () =>
    ((await env.api().get('/api/data').expect(200)).body.team.days[D] ?? []) as TeamDayTask[];

  it('templates: create, patch, order', async () => {
    const mop = await addTemplate('Mop');
    expect(mop).toEqual({
      id: expect.any(String),
      title: 'Mop',
      description: '',
      minutes: 20,
      points: 20,
    });
    const bins = await addTemplate('Bins', 10);
    const patched = (
      await env
        .api()
        .patch(`/api/team/templates/${mop.id}`)
        .send({ special: true, points: 30 })
        .expect(200)
    ).body;
    expect(patched).toMatchObject({ title: 'Mop', points: 30, special: true });
    await env.api().patch('/api/team/templates/nope').send({ title: 'x' }).expect(404);
    const order = (
      await env
        .api()
        .put('/api/team/templates/order')
        .send({ ids: [bins.id, mop.id] })
        .expect(200)
    ).body as TaskTemplate[];
    expect(order.map((t) => t.title)).toEqual(['Bins', 'Mop', '']);
  });

  it('template single is stored, copied into day tasks, and survives backup/restore', async () => {
    const bar = (
      await env
        .api()
        .post('/api/team/templates')
        .send({ title: 'Minibar', minutes: 10, points: 10, single: true })
        .expect(201)
    ).body as TaskTemplate;
    expect(bar.single).toBe(true);
    const copies = (
      await env.api().post(`/api/team/days/${D}/tasks`).send({ templateId: bar.id, count: 2 })
    ).body as TeamDayTask[];
    expect(copies.map((t) => t.single)).toEqual([true, true]);
    // switching it off later doesn't change the planned copies
    const off = (
      await env.api().patch(`/api/team/templates/${bar.id}`).send({ single: false }).expect(200)
    ).body as TaskTemplate;
    expect(off.single).toBeUndefined();
    expect((await day()).map((t) => t.single)).toEqual([true, true]);
    await env.api().patch(`/api/team/templates/${bar.id}`).send({ single: true }).expect(200);

    const backup = (await env.api().get('/api/data?full=1').expect(200)).body;
    await env.api().post('/api/restore').send(backup).expect(200);
    const again = (await env.api().get('/api/data?full=1').expect(200)).body;
    expect(again.team.templates[0].single).toBe(true);
    expect(again.team.days[D].map((t: TeamDayTask) => t.single)).toEqual([true, true]);
  });

  it('copy a template into a day twice gives two tasks', async () => {
    const mop = await addTemplate('Mop');
    const a = await addTask({ templateId: mop.id });
    const b = await addTask({ templateId: mop.id });
    expect(a.id).not.toBe(b.id);
    expect(a).toMatchObject({ templateId: mop.id, title: 'Mop', minutes: 20 });
    expect(a.memberId).toBeUndefined();
    expect((await day()).map((t) => t.id)).toEqual([a.id, b.id]);
  });

  it('count 6 creates six copies in order and returns an array', async () => {
    const mari = await addMember('Mari', '4321');
    const mop = await addTemplate('Mop');
    const bins = await addTemplate('Bins');
    const first = await addTask({ templateId: bins.id, memberId: mari.id });
    const last = await addTask({ templateId: bins.id, memberId: mari.id });
    const res = await env
      .api()
      .post(`/api/team/days/${D}/tasks`)
      .send({ templateId: mop.id, memberId: mari.id, index: 1, count: 6 })
      .expect(201);
    const copies = res.body as TeamDayTask[];
    expect(Array.isArray(copies)).toBe(true);
    expect(copies).toHaveLength(6);
    expect(new Set(copies.map((c) => c.id)).size).toBe(6);
    for (const c of copies) {
      expect(c).toMatchObject({ templateId: mop.id, title: 'Mop', memberId: mari.id });
    }
    expect((await day()).map((t) => t.id)).toEqual([first.id, ...copies.map((c) => c.id), last.id]);
    const end = (
      await env.api().post(`/api/team/days/${D}/tasks`).send({ templateId: bins.id, count: 2 })
    ).body as TeamDayTask[];
    expect((await day()).slice(-2).map((t) => t.id)).toEqual(end.map((c) => c.id));
  });

  it('count 0 or 21 → 400', async () => {
    const mop = await addTemplate('Mop');
    for (const count of [0, 21, 2.5]) {
      await env
        .api()
        .post(`/api/team/days/${D}/tasks`)
        .send({ templateId: mop.id, count })
        .expect(400);
    }
    await env
      .api()
      .post(`/api/team/days/${D}/tasks`)
      .send({ templateId: 'nope', count: 3 })
      .expect(404);
    expect(await day()).toEqual([]);
  });

  it('no count still returns one task', async () => {
    const mop = await addTemplate('Mop');
    const a = await addTask({ templateId: mop.id });
    expect(Array.isArray(a)).toBe(false);
    expect(a).toMatchObject({ templateId: mop.id, title: 'Mop' });
  });

  it('assign, move to another member, unassign, reorder by index', async () => {
    const mari = await addMember('Mari', '4321');
    const ann = await addMember('Ann', '4322');
    const mop = await addTemplate('Mop');
    const a = await addTask({ templateId: mop.id });
    const b = await addTask({ templateId: mop.id, memberId: mari.id });
    expect(b.memberId).toBe(mari.id);
    const move = (id: string, body: { memberId: string | null; index?: number }) =>
      env.api().patch(`/api/team/days/${D}/tasks/${id}`).send(body);

    expect((await move(a.id, { memberId: mari.id }).expect(200)).body.memberId).toBe(mari.id);
    expect((await move(a.id, { memberId: ann.id }).expect(200)).body.memberId).toBe(ann.id);
    const back = (await move(a.id, { memberId: null }).expect(200)).body as TeamDayTask;
    expect(back.memberId).toBeUndefined();
    // reorder Mari's list: a goes in front of b
    await move(a.id, { memberId: mari.id }).expect(200);
    await move(a.id, { memberId: mari.id, index: 0 }).expect(200);
    expect((await day()).filter((t) => t.memberId === mari.id).map((t) => t.id)).toEqual([
      a.id,
      b.id,
    ]);
    await move('nope', { memberId: null }).expect(404);
  });

  it('done sets doneAt, undone clears it; delete → 204', async () => {
    const mop = await addTemplate('Mop');
    const a = await addTask({ templateId: mop.id });
    const url = `/api/team/days/${D}/tasks/${a.id}`;
    const done = (await env.api().put(`${url}/done`).send({ done: true }).expect(200)).body;
    expect(done.doneAt).toEqual(expect.any(String));
    const undone = (await env.api().put(`${url}/done`).send({ done: false }).expect(200)).body;
    expect(undone.doneAt).toBeUndefined();
    await env.api().put(`/api/team/days/${D}/tasks/nope/done`).send({ done: true }).expect(404);
    await env.api().delete(url).expect(204);
    await env.api().delete(url).expect(404);
    expect(await day()).toEqual([]);
  });

  it('template delete keeps day copies', async () => {
    const mop = await addTemplate('Mop');
    const a = await addTask({ templateId: mop.id });
    await env.api().delete(`/api/team/templates/${mop.id}`).expect(204);
    await env.api().delete(`/api/team/templates/${mop.id}`).expect(404);
    expect((await day()).map((t) => [t.id, t.title])).toEqual([[a.id, 'Mop']]);
    const data = (await env.api().get('/api/data').expect(200)).body;
    expect(data.team.templates.map((t: TaskTemplate) => t.id)).toEqual([CLEANING_TEMPLATE_ID]);
  });

  it('schedule 8 then 0 removes it', async () => {
    const mari = await addMember('Mari', '4321');
    const url = `/api/team/schedule/${mari.id}/${D}`;
    expect((await env.api().put(url).send({ hours: 8 }).expect(200)).body).toEqual({
      memberId: mari.id,
      date: D,
      hours: 8,
    });
    let data = (await env.api().get('/api/data').expect(200)).body;
    expect(data.team.schedule).toEqual({ [mari.id]: { [D]: 8 } });
    await env.api().put(url).send({ hours: 0 }).expect(200);
    data = (await env.api().get('/api/data').expect(200)).body;
    expect(data.team.schedule).toEqual({});
    await env.api().put(url).send({ hours: 7.3 }).expect(400);
    await env.api().put(`/api/team/schedule/nope/${D}`).send({ hours: 8 }).expect(404);
    await env.api().put(`/api/team/schedule/${mari.id}/2026-1-2`).send({ hours: 8 }).expect(400);
  });

  it('unknown template 404, archived member 400, bad date 400', async () => {
    const mari = await addMember('Mari', '4321');
    const mop = await addTemplate('Mop');
    const post = (date: string, body: object) =>
      env.api().post(`/api/team/days/${date}/tasks`).send(body);
    await post(D, { templateId: 'nope' }).expect(404);
    await post(D, { templateId: mop.id, memberId: 'nope' }).expect(400);
    await env.api().patch(`/api/team/members/${mari.id}`).send({ archived: true }).expect(200);
    await post(D, { templateId: mop.id, memberId: mari.id }).expect(400);
    const a = await addTask({ templateId: mop.id });
    await env
      .api()
      .patch(`/api/team/days/${D}/tasks/${a.id}`)
      .send({ memberId: mari.id })
      .expect(400);
    await post('2026-13', { templateId: mop.id }).expect(400);
    await env.api().put(`/api/team/days/bad/tasks/${a.id}/done`).send({ done: true }).expect(400);
    await env.api().delete(`/api/team/days/bad/tasks/${a.id}`).expect(400);
    expect(await day()).toHaveLength(1);
  });

  it('GET /data reflects the changes for admin', async () => {
    const mari = await addMember('Mari', '4321');
    const mop = await addTemplate('Mop');
    const a = await addTask({ templateId: mop.id, memberId: mari.id });
    await env.api().put(`/api/team/schedule/${mari.id}/${D}`).send({ hours: 7.5 }).expect(200);
    const team = (await env.api().get('/api/data').expect(200)).body.team;
    expect(team.templates.map((t: TaskTemplate) => t.id)).toEqual([CLEANING_TEMPLATE_ID, mop.id]);
    expect(team.days[D]).toEqual([expect.objectContaining({ id: a.id, memberId: mari.id })]);
    expect(team.schedule[mari.id][D]).toBe(7.5);
  });
});
