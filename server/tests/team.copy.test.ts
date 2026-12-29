import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { type TaskTemplate, type TeamDayTask, type TeamMember } from '@app/shared';
import { setup, type TestEnv } from './helpers';

describe('Team: apply a day to the next day', () => {
  let env: TestEnv;
  const D = '2099-03-10';
  const N = '2099-03-11';

  beforeEach(async () => {
    env = await setup();
  });
  afterEach(async () => {
    await env.cleanup();
  });

  const addMember = async () =>
    (await env.api().post('/api/team/members').send({ name: 'Anna', pin: '2001' }).expect(201))
      .body as TeamMember;
  const addTemplate = async (title: string) =>
    (
      await env
        .api()
        .post('/api/team/templates')
        .send({ title, minutes: 20, points: 5, special: true })
        .expect(201)
    ).body as TaskTemplate;
  const addTask = async (date: string, templateId: string, memberId?: string) =>
    (
      await env
        .api()
        .post(`/api/team/days/${date}/tasks`)
        .send({ templateId, ...(memberId && { memberId }) })
        .expect(201)
    ).body as TeamDayTask;
  const day = async (date: string) =>
    ((await env.api().get('/api/data').expect(200)).body.team.days[date] ?? []) as TeamDayTask[];
  const copy = (date: string) => env.api().post(`/api/team/days/${date}/copy-to-next`).type('json');

  it('copies every task unassigned to the next day', async () => {
    const a = await addTemplate('Check-in');
    const b = await addTemplate('Mop');
    const m = await addMember();
    await addTask(D, a.id);
    await addTask(D, a.id, m.id);
    await addTask(D, b.id);
    const res = await copy(D).expect(200);
    const tasks = res.body.tasks as TeamDayTask[];
    expect(tasks.map((t) => t.title)).toEqual(['Check-in', 'Check-in', 'Mop']);
    expect(tasks.every((t) => !t.memberId && !t.doneAt && t.special && t.templateId)).toBe(true);
    expect(await day(N)).toEqual(tasks);
    expect(await day(D)).toHaveLength(3);
  });

  it('replaces open tasks of the next day but keeps done ones', async () => {
    const a = await addTemplate('Check-in');
    const old = await addTemplate('Old');
    await addTask(D, a.id);
    await addTask(N, old.id);
    const kept = await addTask(N, old.id);
    await env
      .api()
      .put(`/api/team/days/${N}/tasks/${kept.id}/done`)
      .send({ done: true })
      .expect(200);
    const tasks = (await copy(D).expect(200)).body.tasks as TeamDayTask[];
    expect(tasks.map((t) => t.title).sort()).toEqual(['Check-in', 'Old']);
    expect(tasks.find((t) => t.title === 'Old')?.id).toBe(kept.id);
  });

  it('reception and housekeeper get 403', async () => {
    for (const pin of ['0000', '1111'])
      await (
        await env.login(pin)
      )
        .post(`/api/team/days/${D}/copy-to-next`)
        .type('json')
        .expect(403);
  });

  it('a past target day gives 400', async () => {
    await copy('2020-01-01').expect(400);
  });
});
