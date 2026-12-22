import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { type TaskTemplate, type TeamDayTask } from '@app/shared';
import { setup, type TestEnv } from './helpers';

describe('Team: change the time of a card', () => {
  let env: TestEnv;
  const D = '2099-03-10';

  beforeEach(async () => {
    env = await setup();
  });
  afterEach(async () => {
    await env.cleanup();
  });

  const seed = async () => {
    const tpl = (
      await env
        .api()
        .post('/api/team/templates')
        .send({ title: 'Check-in', minutes: 30, points: 30 })
        .expect(201)
    ).body as TaskTemplate;
    const ids: string[] = [];
    for (let i = 0; i < 3; i++) {
      const t = (
        await env.api().post(`/api/team/days/${D}/tasks`).send({ templateId: tpl.id }).expect(201)
      ).body as TeamDayTask;
      ids.push(t.id);
    }
    return { tpl, ids };
  };
  const patch = (body: object) => env.api().patch(`/api/team/days/${D}/tasks/minutes`).send(body);

  it('changes minutes and points of all given copies', async () => {
    const { tpl, ids } = await seed();
    const res = await patch({ ids, minutes: 35 }).expect(200);
    const tasks = res.body as TeamDayTask[];
    expect(tasks).toHaveLength(3);
    expect(tasks.every((t) => t.minutes === 35 && t.points === 35)).toBe(true);
    const data = (await env.api().get('/api/data').expect(200)).body.team;
    expect(data.days[D].every((t: TeamDayTask) => t.minutes === 35)).toBe(true);
    expect(data.templates.find((t: TaskTemplate) => t.id === tpl.id).minutes).toBe(30);
  });

  it('housekeeper and reception get 403', async () => {
    const { ids } = await seed();
    for (const pin of ['1111', '0000']) {
      await (
        await env.login(pin)
      )
        .patch(`/api/team/days/${D}/tasks/minutes`)
        .send({ ids, minutes: 35 })
        .expect(403);
    }
  });

  it('unknown id is 404 and changes nothing', async () => {
    const { ids } = await seed();
    await patch({ ids: [ids[0], 'nope'], minutes: 35 }).expect(404);
    const data = (await env.api().get('/api/data').expect(200)).body.team;
    expect(data.days[D].every((t: TeamDayTask) => t.minutes === 30)).toBe(true);
  });

  it('minutes 0 is 400', async () => {
    const { ids } = await seed();
    await patch({ ids, minutes: 0 }).expect(400);
    await patch({ ids, minutes: 601 }).expect(400);
  });
});
