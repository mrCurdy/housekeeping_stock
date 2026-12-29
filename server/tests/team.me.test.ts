import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  addDays,
  formatDate,
  TEAM_HISTORY_DAYS,
  todayLocal,
  type TeamDayTask,
  type TeamMember,
} from '@app/shared';
import { HOUSEKEEPER_PIN, RECEPTION_PIN, setup, type TestEnv } from './helpers';

interface MeDay {
  member: { id: string; name: string };
  date: string;
  tasks: TeamDayTask[];
  progress: { percent: number; points: number; stars: number; allDone: boolean };
  today: { points: number; stars: number; possible: number; ratio: number; level: string };
  month: Record<string, number>;
  levels: { silver: number; gold: number };
}

describe('Member API: my day', () => {
  let env: TestEnv;
  const today = formatDate(todayLocal());
  const yesterday = formatDate(
    (() => {
      const d = todayLocal();
      d.setDate(d.getDate() - 1);
      return d;
    })(),
  );

  beforeEach(async () => {
    env = await setup();
  });
  afterEach(async () => {
    await env.cleanup();
  });

  const addMember = async (name: string, pin: string) =>
    (await env.api().post('/api/team/members').send({ name, pin }).expect(201)).body as TeamMember;
  const plan = async (
    date: string,
    memberId: string,
    title: string,
    minutes: number,
    special = false,
  ) => {
    const tpl = (
      await env
        .api()
        .post('/api/team/templates')
        .send({ title, minutes, points: special ? Math.round(minutes * 1.5) : minutes, special })
        .expect(201)
    ).body;
    return (
      await env
        .api()
        .post(`/api/team/days/${date}/tasks`)
        .send({ templateId: tpl.id, memberId })
        .expect(201)
    ).body as TeamDayTask;
  };
  const me = async (agent: Awaited<ReturnType<TestEnv['login']>>) =>
    (await agent.get('/api/me/day').expect(200)).body as MeDay;

  it('member sees only own tasks for today and a month score', async () => {
    const mari = await addMember('Mari', '4321');
    const anna = await addMember('Anna', '5678');
    await plan(today, mari.id, 'Mop', 30);
    await plan(today, anna.id, 'Bins', 10);
    await env.api().put(`/api/team/schedule/${mari.id}/${today}`).send({ hours: 8 }).expect(200);
    const day = await me(await env.login('4321'));
    expect(day.member).toEqual({ id: mari.id, name: 'Mari' });
    expect(day.date).toBe(today);
    expect(day.tasks.map((t) => t.title)).toEqual(['Mop']);
    expect(day.progress.percent).toBe(0);
    expect(day.today).toEqual({ points: 0, stars: 0, possible: 480, ratio: 0, level: 'bronze' });
    expect(day.month).toEqual({ points: 0, stars: 0 });
    expect(day.levels).toEqual({ silver: 60, gold: 85 });
  });

  it('done/undo own task today updates progress and points', async () => {
    const mari = await addMember('Mari', '4321');
    const t = await plan(today, mari.id, 'Mop', 30);
    const agent = await env.login('4321');
    const done = (await agent.put(`/api/me/tasks/${t.id}/done`).send({ done: true }).expect(200))
      .body as MeDay;
    expect(done.tasks[0]!.doneAt).toBeTruthy();
    expect(done.progress).toMatchObject({ percent: 100, points: 30, allDone: true });
    expect(done.month.points).toBe(30);
    const undone = (await agent.put(`/api/me/tasks/${t.id}/done`).send({ done: false }).expect(200))
      .body as MeDay;
    expect(undone.tasks[0]!.doneAt).toBeUndefined();
    expect(undone.month.points).toBe(0);
  });

  it('special done task adds a star and bonus points', async () => {
    const mari = await addMember('Mari', '4321');
    const t = await plan(today, mari.id, 'Windows', 20, true);
    const agent = await env.login('4321');
    const d = (await agent.put(`/api/me/tasks/${t.id}/done`).send({ done: true }).expect(200))
      .body as MeDay;
    expect(d.progress).toMatchObject({ stars: 1, points: 30 });
    expect(d.month).toMatchObject({ stars: 1, points: 30 });
  });

  it("/me/day returns today's level; month has points and stars only", async () => {
    const mari = await addMember('Mari', '4321');
    const t = await plan(today, mari.id, 'Mop', 40);
    await plan(today, mari.id, 'Bins', 20);
    await plan(yesterday, mari.id, 'Old', 50);
    await env.api().put(`/api/team/schedule/${mari.id}/${today}`).send({ hours: 1 }).expect(200);
    const agent = await env.login('4321');
    const done = (await agent.put(`/api/me/tasks/${t.id}/done`).send({ done: true }).expect(200))
      .body as MeDay;
    expect(done.today).toEqual({
      points: 40,
      stars: 0,
      possible: 60,
      ratio: 40 / 60,
      level: 'silver',
    });
    expect(done.month).toEqual({ points: 40, stars: 0 });
  });

  it("another member's task → 404", async () => {
    await addMember('Mari', '4321');
    const anna = await addMember('Anna', '5678');
    const t = await plan(today, anna.id, 'Bins', 10);
    const agent = await env.login('4321');
    await agent.put(`/api/me/tasks/${t.id}/done`).send({ done: true }).expect(404);
    await agent.put('/api/me/tasks/nope/done').send({ done: true }).expect(404);
  });

  it("yesterday's task → 404", async () => {
    const mari = await addMember('Mari', '4321');
    const t = await plan(yesterday, mari.id, 'Mop', 30);
    const agent = await env.login('4321');
    await agent.put(`/api/me/tasks/${t.id}/done`).send({ done: true }).expect(404);
  });

  it("a member's day ignores 400-day-old tasks and never reads the whole dataset", async () => {
    const mari = await addMember('Mari', '4321');
    const old = formatDate(addDays(todayLocal(), -TEAM_HISTORY_DAYS));
    const tpl = await env.db.team.addTemplate({
      title: 'Old',
      description: '',
      minutes: 50,
      points: 50,
    });
    const oldTask = (await env.db.team.addDayTask(old, tpl.id, mari.id))!;
    await env.db.team.setDone(old, oldTask.id, true);
    await env.db.team.setHours(mari.id, old, 8);
    const t = await plan(today, mari.id, 'Mop', 30);
    const agent = await env.login('4321');
    const snapshot = vi.spyOn(env.db, 'snapshot');
    const day = await me(agent);
    expect(day.tasks.map((x) => x.title)).toEqual(['Mop']);
    expect(day.month).toEqual({ points: 0, stars: 0 });
    expect(day.today).toMatchObject({ points: 0, possible: 30 });
    const done = (await agent.put(`/api/me/tasks/${t.id}/done`).send({ done: true }).expect(200))
      .body as MeDay;
    expect(done.month.points).toBe(30);
    expect(snapshot).not.toHaveBeenCalled();
  });

  it('shared housekeeper PIN, reception and admin → 403', async () => {
    const mari = await addMember('Mari', '4321');
    const t = await plan(today, mari.id, 'Mop', 30);
    for (const agent of [
      await env.login(HOUSEKEEPER_PIN),
      await env.login(RECEPTION_PIN),
      env.api(),
    ]) {
      await agent.get('/api/me/day').expect(403);
      await agent.put(`/api/me/tasks/${t.id}/done`).send({ done: true }).expect(403);
    }
    await env.request().get('/api/me/day').expect(401);
  });

  it('PUT /me/look stores palette and theme; /auth/me returns it; non-member → 403; bad palette → 400', async () => {
    const mari = await addMember('Mari', '4321');
    const agent = await env.login('4321');
    expect((await agent.get('/api/auth/me').expect(200)).body.member).toEqual({
      id: mari.id,
      name: 'Mari',
    });
    expect(
      (await agent.put('/api/me/look').send({ palette: 'graphite', theme: 'dark' }).expect(200))
        .body,
    ).toEqual({ palette: 'graphite', theme: 'dark' });
    // A missing field keeps its value; the defaults (aurora, light) aren't stored
    expect((await agent.put('/api/me/look').send({ palette: 'lagoon' }).expect(200)).body).toEqual({
      palette: 'lagoon',
      theme: 'dark',
    });
    expect((await agent.get('/api/auth/me').expect(200)).body.member).toEqual({
      id: mari.id,
      name: 'Mari',
      look: { palette: 'lagoon', theme: 'dark' },
    });
    expect(
      (await agent.put('/api/me/look').send({ palette: 'aurora', theme: 'light' }).expect(200))
        .body,
    ).toEqual({});
    expect((await agent.get('/api/auth/me').expect(200)).body.member).not.toHaveProperty('look');
    await agent.put('/api/me/look').send({ palette: 'neon' }).expect(400);
    await agent.put('/api/me/look').send({ theme: 'dim' }).expect(400);
    for (const pin of [HOUSEKEEPER_PIN, RECEPTION_PIN]) {
      await (await env.login(pin)).put('/api/me/look').send({ palette: 'lagoon' }).expect(403);
    }
    await env.api().put('/api/me/look').send({ palette: 'lagoon' }).expect(403);
  });

  it("PUT /me/look { lang: 'ru' } is stored and returned by /auth/me; lang 'de' → 400", async () => {
    await addMember('Mari', '4321');
    const agent = await env.login('4321');
    await agent.put('/api/me/look').send({ palette: 'lagoon' }).expect(200);
    expect((await agent.put('/api/me/look').send({ lang: 'ru' }).expect(200)).body).toEqual({
      palette: 'lagoon',
      lang: 'ru',
    });
    expect((await agent.get('/api/auth/me').expect(200)).body.member.look).toEqual({
      palette: 'lagoon',
      lang: 'ru',
    });
    await agent.put('/api/me/look').send({ lang: 'de' }).expect(400);
    expect((await agent.get('/api/auth/me').expect(200)).body.member.look.lang).toBe('ru');
  });
});
