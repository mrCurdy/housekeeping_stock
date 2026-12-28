import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  addDays,
  formatDate,
  parseDateLocal,
  type TaskTemplate,
  type TeamData,
  type TeamMember,
  todayLocal,
} from '@app/shared';
import { setup, type TestEnv } from './helpers';

describe('Team days: no automatic daily plan (#048)', () => {
  let env: TestEnv;
  const today = formatDate(todayLocal());
  const day = (n: number) => formatDate(addDays(parseDateLocal(today), n));

  beforeEach(async () => {
    env = await setup();
  });
  afterEach(async () => {
    await env.cleanup();
  });

  const addTemplate = async (title: string) =>
    (
      await env
        .api()
        .post('/api/team/templates')
        .send({ title, minutes: 10, points: 10 })
        .expect(201)
    ).body as TaskTemplate;
  const add = (date: string, body: Record<string, unknown>) =>
    env.api().post(`/api/team/days/${date}/tasks`).send(body).expect(201);
  const team = async () =>
    (await env.api().get('/api/data?full=1').expect(200)).body.team as TeamData;

  it("a future day stays empty after today's tasks are edited (board and My day)", async () => {
    const mari = (
      await env.api().post('/api/team/members').send({ name: 'Mari', pin: '4321' }).expect(201)
    ).body as TeamMember;
    const mop = await addTemplate('Mop');
    const bins = await addTemplate('Bins');
    await add(today, { templateId: mop.id, count: 2 });
    await add(today, { templateId: bins.id, memberId: mari.id });
    const t = await team();
    expect(t.days[day(1)]).toBeUndefined();
    expect(t).not.toHaveProperty('plans');
    expect(t).not.toHaveProperty('daysFilled');
    // the old "open" route is gone
    await env
      .api()
      .post(`/api/team/days/${day(1)}/open`)
      .type('json')
      .expect(404);
    // My day for a member on a new day reads nothing and fills nothing
    await env.db.replace({ ...(await env.db.snapshot()), team: { ...t, days: {} } });
    const agent = await env.login('4321');
    const me = (await agent.get('/api/me/day').expect(200)).body as { tasks?: unknown[] };
    expect(me.tasks ?? []).toEqual([]);
    expect((await team()).days).toEqual({});
  });

  it('an old backup with plans/daysFilled restores (fields ignored)', async () => {
    const mop = await addTemplate('Mop');
    await add(day(1), { templateId: mop.id });
    const backup = (await env.api().get('/api/data?full=1').expect(200)).body;
    backup.team.plans = [{ from: day(1), templateIds: [mop.id] }];
    backup.team.daysFilled = [day(1), day(2)];
    await env.api().post('/api/restore').send(backup).expect(200);
    const restored = await team();
    expect(restored.days[day(1)]?.map((x) => x.templateId)).toEqual([mop.id]);
    expect(restored).not.toHaveProperty('plans');
    expect(restored).not.toHaveProperty('daysFilled');
    expect(restored.days[day(2)]).toBeUndefined();
  });
});
