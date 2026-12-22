import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  CLEANING_TEMPLATE_ID,
  formatDate,
  todayLocal,
  type TaskTemplate,
  type TeamDayTask,
  type TeamMember,
} from '@app/shared';
import { setup, type TestEnv } from './helpers';

describe('Team: task titles in several languages (#055)', () => {
  let env: TestEnv;

  beforeEach(async () => {
    env = await setup();
  });
  afterEach(async () => {
    await env.cleanup();
  });

  const templates = async () =>
    ((await env.api().get('/api/data').expect(200)).body.team.templates ?? []) as TaskTemplate[];
  const create = async (body: object) =>
    (await env.api().post('/api/team/templates').send(body).expect(201)).body as TaskTemplate;

  it('create stores base and that language', async () => {
    const tpl = await create({
      title: 'Room check-in',
      description: 'Bed and bath',
      minutes: 20,
      points: 20,
      lang: 'en',
    });
    expect(tpl).toMatchObject({
      title: 'Room check-in',
      titles: { en: 'Room check-in' },
      description: 'Bed and bath',
      descriptions: { en: 'Bed and bath' },
    });
    expect((await templates()).find((x) => x.id === tpl.id)?.titles).toEqual({
      en: 'Room check-in',
    });
    // No lang (old clients): base only
    const old = await create({ title: 'Mop', minutes: 10, points: 10 });
    expect(old.titles).toBeUndefined();
  });

  it('renaming a template in et keeps the en title', async () => {
    const tpl = await create({ title: 'Room check-in', minutes: 20, points: 20, lang: 'en' });
    await env
      .api()
      .patch(`/api/team/templates/${tpl.id}`)
      .send({ title: 'Toa sisseregistreerimine', description: 'Voodi', lang: 'et' })
      .expect(200);
    const saved = (await templates()).find((x) => x.id === tpl.id)!;
    expect(saved.title).toBe('Room check-in');
    expect(saved.titles).toEqual({ en: 'Room check-in', et: 'Toa sisseregistreerimine' });
    expect(saved.descriptions).toEqual({ et: 'Voodi' });
    expect(saved.description).toBe('');
  });

  it('the built-in General cleaning renamed in et keeps its empty base', async () => {
    await env
      .api()
      .patch(`/api/team/templates/${CLEANING_TEMPLATE_ID}`)
      .send({ title: 'Suurpuhastus', lang: 'et' })
      .expect(200);
    const saved = (await templates()).find((x) => x.id === CLEANING_TEMPLATE_ID)!;
    expect(saved.title).toBe('');
    expect(saved.titles).toEqual({ et: 'Suurpuhastus' });
  });

  it("/me/day shows the member's language version, else the base", async () => {
    const today = formatDate(todayLocal());
    const maria = (
      await env.api().post('/api/team/members').send({ name: 'Maria', pin: '4321' }).expect(201)
    ).body as TeamMember;
    const tpl = await create({ title: 'Room check-in', minutes: 20, points: 20, lang: 'en' });
    const plain = await create({ title: 'Mop', minutes: 10, points: 10, lang: 'en' });
    await env
      .api()
      .patch(`/api/team/templates/${tpl.id}`)
      .send({ title: 'Заселение', lang: 'ru' })
      .expect(200);
    for (const t of [tpl, plain])
      await env
        .api()
        .post(`/api/team/days/${today}/tasks`)
        .send({ templateId: t.id, memberId: maria.id })
        .expect(201);
    const agent = await env.login('4321');
    await agent.put('/api/me/look').send({ lang: 'ru' }).expect(200);
    const tasks = (await agent.get('/api/me/day').expect(200)).body.tasks as TeamDayTask[];
    expect(tasks.map((t) => t.title)).toEqual(['Заселение', 'Mop']);
    await agent.put('/api/me/look').send({ lang: 'et' }).expect(200);
    const et = (await agent.get('/api/me/day').expect(200)).body.tasks as TeamDayTask[];
    expect(et.map((t) => t.title)).toEqual(['Room check-in', 'Mop']);
  });
});
