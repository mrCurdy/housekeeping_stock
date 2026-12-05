import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  backupSchema,
  type DayTemplate,
  type TaskTemplate,
  type TeamDayTask,
  type TeamMember,
} from '@app/shared';
import { setup, type TestEnv } from './helpers';

describe('Team: day templates', () => {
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
  const done = (date: string, id: string) =>
    env.api().put(`/api/team/days/${date}/tasks/${id}/done`).send({ done: true }).expect(200);
  const team = async () => (await env.api().get('/api/data').expect(200)).body.team;
  const save = (name: string, date = D) =>
    env.api().post('/api/team/day-templates').send({ name, date });

  it('saves a day as a named template without people, done state or rooms', async () => {
    const a = await addTemplate('Check-in');
    const b = await addTemplate('Mop');
    const m = await addMember();
    await addTask(D, a.id);
    const assigned = await addTask(D, b.id, m.id);
    await done(D, assigned.id);
    const tpl = (await save('  Short day  ').expect(201)).body as DayTemplate;
    expect(tpl.name).toBe('Short day');
    expect(tpl.tasks.map((t) => t.title)).toEqual(['Check-in', 'Mop']);
    for (const t of tpl.tasks) {
      expect(t).not.toHaveProperty('memberId');
      expect(t).not.toHaveProperty('doneAt');
      expect(t).not.toHaveProperty('roomId');
      expect(t).toMatchObject({ minutes: 20, points: 5, special: true });
    }
    const data = await team();
    expect(data.dayTemplates).toEqual([tpl]);
    expect(data.dayTemplateOf).toEqual({ [D]: tpl.id });
  });

  it('applying a template replaces open tasks, keeps done ones and marks the day', async () => {
    const a = await addTemplate('Check-in');
    const old = await addTemplate('Old');
    const m = await addMember();
    await addTask(D, a.id, m.id);
    const tpl = (await save('Full').expect(201)).body as DayTemplate;
    await addTask(N, old.id);
    const kept = await addTask(N, old.id);
    await done(N, kept.id);
    const res = await env
      .api()
      .post(`/api/team/days/${N}/apply-template`)
      .send({ templateId: tpl.id })
      .expect(200);
    const tasks = res.body.tasks as TeamDayTask[];
    expect(tasks.map((t) => t.title)).toEqual(['Old', 'Check-in']);
    expect(tasks[0]!.id).toBe(kept.id);
    expect(tasks[1]).not.toHaveProperty('memberId');
    expect(tasks[1]!.templateId).toBe(a.id);
    const data = await team();
    expect(data.days[N]).toEqual(tasks);
    expect(data.dayTemplateOf[N]).toBe(tpl.id);
    await env
      .api()
      .post(`/api/team/days/${N}/apply-template`)
      .send({ templateId: 'nope' })
      .expect(404);
  });

  it('rename, update from day and delete (day forgets it)', async () => {
    const a = await addTemplate('Check-in');
    const b = await addTemplate('Mop');
    await addTask(D, a.id);
    const tpl = (await save('One').expect(201)).body as DayTemplate;
    await addTask(N, b.id);
    await addTask(N, b.id);
    const renamed = (
      await env.api().patch(`/api/team/day-templates/${tpl.id}`).send({ name: 'Two' }).expect(200)
    ).body as DayTemplate;
    expect(renamed).toEqual({ ...tpl, name: 'Two' });
    const updated = (
      await env.api().patch(`/api/team/day-templates/${tpl.id}`).send({ fromDate: N }).expect(200)
    ).body as DayTemplate;
    expect(updated.name).toBe('Two');
    expect(updated.tasks.map((t) => t.title)).toEqual(['Mop', 'Mop']);
    await env.api().delete(`/api/team/day-templates/${tpl.id}`).expect(204);
    await env.api().delete(`/api/team/day-templates/${tpl.id}`).expect(404);
    await env.api().patch(`/api/team/day-templates/${tpl.id}`).send({ name: 'X' }).expect(404);
    const data = await team();
    expect(data.dayTemplates ?? []).toEqual([]);
    expect(data.dayTemplateOf ?? {}).toEqual({});
    expect(data.days[D]).toHaveLength(1);
  });

  it('a taken name is 400', async () => {
    const a = await addTemplate('Check-in');
    await addTask(D, a.id);
    const first = (await save('Short').expect(201)).body as DayTemplate;
    const res = await save('short').expect(400);
    expect(res.body.error.details).toMatchObject({ nameTaken: true });
    const other = (await save('Long').expect(201)).body as DayTemplate;
    await env
      .api()
      .patch(`/api/team/day-templates/${other.id}`)
      .send({ name: 'SHORT' })
      .expect(400);
    // its own name (other case) is fine
    await env
      .api()
      .patch(`/api/team/day-templates/${first.id}`)
      .send({ name: 'SHORT' })
      .expect(200);
    await save('').expect(400);
    await save('x'.repeat(61)).expect(400);
  });

  it('the backup keeps dayTemplates and dayTemplateOf', async () => {
    const a = await addTemplate('Check-in');
    await addTask(D, a.id);
    const tpl = (await save('Short').expect(201)).body as DayTemplate;
    const snap = (await env.api().get('/api/data').expect(200)).body;
    const parsed = backupSchema.parse(JSON.parse(JSON.stringify(snap)));
    expect(parsed.team?.dayTemplates).toEqual([tpl]);
    expect(parsed.team?.dayTemplateOf).toEqual({ [D]: tpl.id });
  });

  it('housekeeper gets 403', async () => {
    for (const pin of ['0000', '1111']) {
      const api = await env.login(pin);
      await api.post('/api/team/day-templates').send({ name: 'X', date: D }).expect(403);
      await api.delete('/api/team/day-templates/x').expect(403);
      await api.post(`/api/team/days/${D}/apply-template`).send({ templateId: 'x' }).expect(403);
    }
  });
});
