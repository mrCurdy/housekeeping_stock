import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  addDays,
  formatDate,
  parseDateLocal,
  type TaskTemplate,
  type TeamData,
  type TeamDayTask,
  type TeamMember,
  todayLocal,
} from '@app/shared';
import { HOUSEKEEPER_PIN, RECEPTION_PIN, setup, type TestEnv } from './helpers';

describe('Team daily plan: saved from the Day list, fills later days', () => {
  let env: TestEnv;
  const today = formatDate(todayLocal());
  const day = (n: number) => formatDate(addDays(parseDateLocal(today), n));

  beforeEach(async () => {
    env = await setup();
  });
  afterEach(async () => {
    await env.cleanup();
  });

  const addMember = async (name: string, pin: string) =>
    (await env.api().post('/api/team/members').send({ name, pin }).expect(201)).body as TeamMember;
  const addTemplate = async (title: string) =>
    (
      await env
        .api()
        .post('/api/team/templates')
        .send({ title, minutes: 10, points: 10 })
        .expect(201)
    ).body as TaskTemplate;
  const add = async (date: string, body: Record<string, unknown>) =>
    (await env.api().post(`/api/team/days/${date}/tasks`).send(body).expect(201)).body as
      TeamDayTask | TeamDayTask[];
  const team = async () =>
    (await env.api().get('/api/data?full=1').expect(200)).body.team as TeamData;
  const tasksOf = async (date: string) => (await team()).days[date] ?? [];
  const open = async (date: string) =>
    (await env.api().post(`/api/team/days/${date}/open`).expect(200)).body as TeamDayTask[];

  it('adding a task to tomorrow saves a plan version from tomorrow (each task once, Day order, assigned included)', async () => {
    const mari = await addMember('Mari', '4321');
    const mop = await addTemplate('Mop');
    const bins = await addTemplate('Bins');
    await add(day(1), { templateId: bins.id, count: 3 });
    await add(day(1), { templateId: mop.id, memberId: mari.id });
    expect((await team()).plans).toEqual([{ from: day(1), templateIds: [bins.id, mop.id] }]);
    // reordering in the pool changes the plan's order
    const pool = (await tasksOf(day(1))).filter((t) => !t.memberId);
    await env
      .api()
      .patch(`/api/team/days/${day(1)}/tasks/${pool[0]!.id}`)
      .send({ memberId: null, index: 2 })
      .expect(200);
    expect((await team()).plans).toEqual([{ from: day(1), templateIds: [bins.id, mop.id] }]);
    // removing the only Mop drops it from the plan
    const mopTask = (await tasksOf(day(1))).find((t) => t.templateId === mop.id)!;
    await env
      .api()
      .delete(`/api/team/days/${day(1)}/tasks/${mopTask.id}`)
      .expect(204);
    expect((await team()).plans).toEqual([{ from: day(1), templateIds: [bins.id] }]);
  });

  it('opening an unfilled day after it gets one copy of each plan task; opening it again adds nothing', async () => {
    const mop = await addTemplate('Mop');
    const bins = await addTemplate('Bins');
    await add(day(1), { templateId: mop.id, count: 4 });
    await add(day(1), { templateId: bins.id });
    const tasks = await open(day(3));
    expect(tasks.map((t) => [t.templateId, t.memberId])).toEqual([
      [mop.id, undefined],
      [bins.id, undefined],
    ]);
    expect(await open(day(3))).toHaveLength(2);
    expect(await tasksOf(day(3))).toHaveLength(2);
    expect((await team()).daysFilled).toContain(day(3));
  });

  it("a day cleared by the admin isn't refilled", async () => {
    const mop = await addTemplate('Mop');
    await add(day(1), { templateId: mop.id });
    const [task] = await open(day(2));
    await env
      .api()
      .delete(`/api/team/days/${day(2)}/tasks/${task!.id}`)
      .expect(204);
    expect(await open(day(2))).toEqual([]);
    // the empty day stopped the plan from there
    expect(await open(day(4))).toEqual([]);
  });

  it('past days are never filled', async () => {
    const mop = await addTemplate('Mop');
    await add(day(-3), { templateId: mop.id });
    expect((await team()).plans ?? []).toEqual([]);
    await add(today, { templateId: mop.id });
    expect(await open(day(-1))).toEqual([]);
  });

  it("editing a later day doesn't change an earlier day's plan or tasks", async () => {
    const mop = await addTemplate('Mop');
    const bins = await addTemplate('Bins');
    await add(day(1), { templateId: mop.id });
    await add(day(5), { templateId: bins.id });
    expect((await team()).plans).toEqual([
      { from: day(1), templateIds: [mop.id] },
      { from: day(5), templateIds: [bins.id] },
    ]);
    expect((await open(day(3))).map((t) => t.templateId)).toEqual([mop.id]);
    expect((await open(day(6))).map((t) => t.templateId)).toEqual([bins.id]);
    // an edit of day 2 keeps the later version
    await add(day(2), { templateId: bins.id });
    expect((await team()).plans!.map((p) => p.from)).toEqual([day(1), day(2), day(5)]);
  });

  it("GET /me/day fills today from the plan for the member's day", async () => {
    await addMember('Mari', '4321');
    const mop = await addTemplate('Mop');
    await add(today, { templateId: mop.id });
    // a version from today, but today is already edited; tomorrow is filled by its first read
    await env.db.replace({
      ...(await env.db.snapshot()),
      team: { ...(await team()), days: {}, daysFilled: [] },
    });
    const agent = await env.login('4321');
    await agent.get('/api/me/day').expect(200);
    const tasks = await tasksOf(today);
    expect(tasks.map((t) => [t.templateId, t.memberId])).toEqual([[mop.id, undefined]]);
    await agent.get('/api/me/day').expect(200);
    expect(await tasksOf(today)).toHaveLength(1);
  });

  it('deleted template skipped; the built-in cleaning fills one card without a room', async () => {
    const mop = await addTemplate('Mop');
    const bins = await addTemplate('Bins');
    await add(day(1), { templateId: mop.id });
    await add(day(1), { templateId: 'tpl-general-cleaning', count: 2 });
    await add(day(1), { templateId: bins.id });
    await env.api().delete(`/api/team/templates/${mop.id}`).expect(204);
    const tasks = await open(day(2));
    expect(tasks.map((t) => t.templateId)).toEqual(['tpl-general-cleaning', bins.id]);
    expect(tasks[0]).toMatchObject({ kind: 'cleaning', single: true });
    expect(tasks[0]!.roomId).toBeUndefined();
  });

  it('backup/restore keeps plans', async () => {
    const mop = await addTemplate('Mop');
    await add(day(1), { templateId: mop.id });
    await open(day(2));
    const backup = (await env.api().get('/api/data?full=1').expect(200)).body;
    await add(day(3), { templateId: mop.id });
    await env.api().post('/api/restore').send(backup).expect(200);
    const restored = await team();
    expect(restored.plans).toEqual([{ from: day(1), templateIds: [mop.id] }]);
    expect(restored.daysFilled).toEqual([day(1), day(2)]);
  });

  it('reception/housekeeper → 403 on /team/days/:date/open', async () => {
    for (const pin of [RECEPTION_PIN, HOUSEKEEPER_PIN]) {
      const agent = await env.login(pin);
      await agent.post(`/api/team/days/${day(1)}/open`).expect(403);
    }
    await env
      .request()
      .post(`/api/team/days/${day(1)}/open`)
      .expect(401);
  });
});
