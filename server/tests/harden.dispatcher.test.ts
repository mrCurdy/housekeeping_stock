import { localizeTask, todayLocal, formatDate, type TaskTemplate } from '@app/shared';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { setup, type TestEnv } from './helpers';

/** H16: odd input, unknown ids and concurrent calls on the Dispatcher's routes. */
describe('harden: dispatcher', () => {
  let env: TestEnv;
  const today = formatDate(todayLocal());
  beforeEach(async () => {
    env = await setup();
  });
  afterEach(() => env.cleanup());

  const template = async (description = '') =>
    (
      await env
        .api()
        .post('/api/team/templates')
        .send({ title: 'Lobby', description, minutes: 10, points: 10, lang: 'en' })
        .expect(201)
    ).body as TaskTemplate;

  it('a date that does not exist is refused on every day route', async () => {
    const bad = '/api/team/days/2026-02-30';
    await env.api().post(`${bad}/tasks`).send({ templateId: 'x' }).expect(400);
    await env.api().post(`${bad}/copy-to-next`).send({}).expect(400);
    await env.api().post(`${bad}/apply-template`).send({ templateId: 'x' }).expect(400);
    await env
      .api()
      .patch(`${bad}/tasks/minutes`)
      .send({ ids: ['x'], minutes: 5 })
      .expect(400);
    await env.api().patch(`${bad}/tasks/x`).send({ memberId: null }).expect(400);
    await env.api().put(`${bad}/tasks/x/done`).send({ done: true }).expect(400);
    await env.api().delete(`${bad}/tasks/x`).expect(400);
    await env.api().put('/api/team/schedule/x/2026-02-30').send({ hours: 8 }).expect(400);
  });

  it('unknown ids give 404 (400 for an unknown assignee) and store nothing', async () => {
    const day = `/api/team/days/${today}`;
    await env.api().post(`${day}/tasks`).send({ templateId: 'nope' }).expect(404);
    await env.api().post(`${day}/tasks`).send({ templateId: 'x', memberId: 'nope' }).expect(400);
    await env.api().patch(`${day}/tasks/nope`).send({ memberId: null }).expect(404);
    await env.api().put(`${day}/tasks/nope/done`).send({ done: true }).expect(404);
    await env.api().delete(`${day}/tasks/nope`).expect(404);
    await env.api().post(`${day}/apply-template`).send({ templateId: 'nope' }).expect(404);
    await env.api().put(`/api/team/schedule/nope/${today}`).send({ hours: 8 }).expect(404);
    await env.api().put('/api/team/members/nope/pin').send({ pin: '4321' }).expect(404);
    await env.api().patch('/api/team/members/nope').send({ name: 'x' }).expect(404);
    await env.api().delete('/api/team/members/nope').expect(404);
    await env.api().patch('/api/team/templates/nope').send({ points: 1 }).expect(404);
    await env.api().delete('/api/team/templates/nope').expect(404);
    await env.api().patch('/api/team/day-templates/nope').send({ name: 'x' }).expect(404);
    await env.api().delete('/api/team/day-templates/nope').expect(404);
    const data = (await env.api().get('/api/data?full=1').expect(200)).body;
    expect(data.team.days).toEqual({});
    expect(data.team.schedule).toEqual({});
  });

  it('two members created at once with one PIN: only one is stored', async () => {
    const add = (name: string) => env.api().post('/api/team/members').send({ name, pin: '2001' });
    const statuses = (await Promise.all([add('Anna'), add('Maria')])).map((r) => r.status);
    expect(statuses.sort()).toEqual([201, 400]);
    const data = (await env.api().get('/api/data').expect(200)).body;
    expect(data.team.members).toHaveLength(1);
  });

  it.fails('#195: a task description cleared in the editor stays cleared', async () => {
    const tpl = await template('Use the blue cloth');
    const cleared = (
      await env
        .api()
        .patch(`/api/team/templates/${tpl.id}`)
        .send({ description: '', lang: 'en' })
        .expect(200)
    ).body as TaskTemplate;
    expect(localizeTask(cleared, cleared, 'en').description).toBe('');
  });
});
