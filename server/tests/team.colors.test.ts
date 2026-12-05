import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { type TaskTemplate, type TeamDayTask, type TeamMember } from '@app/shared';
import { setup, type TestEnv } from './helpers';

describe('Team: library task colours', () => {
  let env: TestEnv;

  beforeEach(async () => {
    env = await setup();
  });
  afterEach(async () => {
    await env.cleanup();
  });

  const templates = async () =>
    ((await env.api().get('/api/data').expect(200)).body.team.templates ?? []) as TaskTemplate[];

  it('a template keeps its colour', async () => {
    const tpl = (
      await env
        .api()
        .post('/api/team/templates')
        .send({ title: 'Room check-in', minutes: 20, points: 20, color: 'green' })
        .expect(201)
    ).body as TaskTemplate;
    expect(tpl.color).toBe('green');
    expect((await templates()).find((x) => x.id === tpl.id)?.color).toBe('green');

    await env.api().patch(`/api/team/templates/${tpl.id}`).send({ color: 'blue' }).expect(200);
    expect((await templates()).find((x) => x.id === tpl.id)?.color).toBe('blue');

    // A day copy doesn't store it: cards read it from the template
    const copy = (
      await env
        .api()
        .post('/api/team/days/2099-03-10/tasks')
        .send({ templateId: tpl.id })
        .expect(201)
    ).body as TeamDayTask & { color?: string };
    expect(copy.color).toBeUndefined();

    // null = no colour
    await env.api().patch(`/api/team/templates/${tpl.id}`).send({ color: null }).expect(200);
    const cleared = (await templates()).find((x) => x.id === tpl.id)!;
    expect('color' in cleared).toBe(false);
  });

  it('an invalid colour → 400', async () => {
    await env
      .api()
      .post('/api/team/templates')
      .send({ title: 'X', minutes: 20, points: 20, color: 'magenta' })
      .expect(400);
  });

  it('a backup with colours restores them; one without still restores', async () => {
    const tpl = (
      await env
        .api()
        .post('/api/team/templates')
        .send({ title: 'Corridor', minutes: 20, points: 20, color: 'teal' })
        .expect(201)
    ).body as TaskTemplate;
    const backup = (await env.api().get('/api/data').expect(200)).body;
    await env.api().post('/api/restore').send(backup).expect(200);
    expect((await templates()).find((x) => x.id === tpl.id)?.color).toBe('teal');

    const old = structuredClone(backup);
    delete old.team.templates.find((x: TaskTemplate) => x.id === tpl.id).color;
    old.team.templates.push({
      id: 'bad',
      title: 'Bad',
      description: '',
      minutes: 5,
      points: 5,
      color: 'magenta',
    });
    await env.api().post('/api/restore').send(old).expect(200);
    const after = await templates();
    expect('color' in after.find((x) => x.id === tpl.id)!).toBe(false);
    expect('color' in after.find((x) => x.id === 'bad')!).toBe(false);
  });
});

describe('Team: member board colours (#054)', () => {
  let env: TestEnv;

  beforeEach(async () => {
    env = await setup();
  });
  afterEach(async () => {
    await env.cleanup();
  });

  const members = async () =>
    ((await env.api().get('/api/data').expect(200)).body.team.members ?? []) as TeamMember[];

  it("a member keeps the admin's board colour", async () => {
    const m = (
      await env.api().post('/api/team/members').send({ name: 'Maria', pin: '4321' }).expect(201)
    ).body as TeamMember;
    const patched = (
      await env.api().patch(`/api/team/members/${m.id}`).send({ color: 'pink' }).expect(200)
    ).body as TeamMember;
    expect(patched.color).toBe('pink');
    expect((await members()).find((x) => x.id === m.id)?.color).toBe('pink');

    // Other fields keep it
    await env.api().patch(`/api/team/members/${m.id}`).send({ name: 'Maria K' }).expect(200);
    expect((await members()).find((x) => x.id === m.id)?.color).toBe('pink');

    // Survives a backup round trip
    const backup = (await env.api().get('/api/data').expect(200)).body;
    await env.api().post('/api/restore').send(backup).expect(200);
    expect((await members()).find((x) => x.id === m.id)?.color).toBe('pink');

    // The member's own day never carries it
    const day = (await (await env.login('4321')).get('/api/me/day').expect(200)).body;
    expect(JSON.stringify(day)).not.toContain('pink');
    expect('color' in day.member).toBe(false);

    // Invalid → 400, null clears
    await env.api().patch(`/api/team/members/${m.id}`).send({ color: 'magenta' }).expect(400);
    await env.api().patch(`/api/team/members/${m.id}`).send({ color: null }).expect(200);
    expect('color' in (await members()).find((x) => x.id === m.id)!).toBe(false);
  });

  it("a template's everyDays is saved, edited, cleared and kept in backups", async () => {
    const tpl = (
      await env
        .api()
        .post('/api/team/templates')
        .send({ title: 'Linen', minutes: 20, points: 20, everyDays: 7 })
        .expect(201)
    ).body as TaskTemplate;
    expect(tpl.everyDays).toBe(7);
    const templates = async () =>
      ((await env.api().get('/api/data').expect(200)).body.team.templates ?? []) as TaskTemplate[];
    const every = async () => (await templates()).find((x) => x.id === tpl.id)?.everyDays;
    expect(await every()).toBe(7);

    await env.api().patch(`/api/team/templates/${tpl.id}`).send({ everyDays: 3 }).expect(200);
    expect(await every()).toBe(3);

    const backup = (await env.api().get('/api/data').expect(200)).body;
    await env.api().post('/api/restore').send(backup).expect(200);
    expect(await every()).toBe(3);

    // A day copy doesn't carry it
    const copy = (
      await env
        .api()
        .post('/api/team/days/2099-03-10/tasks')
        .send({ templateId: tpl.id })
        .expect(201)
    ).body as TeamDayTask & { everyDays?: number };
    expect(copy.everyDays).toBeUndefined();

    await env.api().patch(`/api/team/templates/${tpl.id}`).send({ everyDays: null }).expect(200);
    expect(await every()).toBeUndefined();

    for (const bad of [0, 366, 1.5])
      await env
        .api()
        .post('/api/team/templates')
        .send({ title: 'X', minutes: 20, points: 20, everyDays: bad })
        .expect(400);
  });
});
