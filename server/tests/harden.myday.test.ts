import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { formatDate, todayLocal, type TeamDayTask, type TeamMember } from '@app/shared';
import { HOUSEKEEPER_PIN, RECEPTION_PIN, setup, type TestEnv } from './helpers';

describe('H17: my day abuse cases', () => {
  let env: TestEnv;
  const today = formatDate(todayLocal());

  beforeEach(async () => {
    env = await setup();
  });
  afterEach(async () => {
    await env.cleanup();
  });

  const addMember = async (name: string, pin: string) =>
    (await env.api().post('/api/team/members').send({ name, pin }).expect(201)).body as TeamMember;
  const addTask = async (templateId: string, memberId: string) =>
    (
      await env
        .api()
        .post(`/api/team/days/${today}/tasks`)
        .send({ templateId, memberId })
        .expect(201)
    ).body as TeamDayTask;
  const mop = async (memberId: string) => {
    const tpl = (
      await env.api().post('/api/team/templates').send({ title: 'Mop', minutes: 10, points: 10 })
    ).body;
    return addTask(tpl.id, memberId);
  };
  const cleaningTask = async (memberId: string) => {
    const room = (await env.api().post('/api/rooms').send({ number: '305' }).expect(201)).body;
    const task = await addTask('tpl-general-cleaning', memberId);
    await env
      .api()
      .patch(`/api/team/days/${today}/tasks/${task.id}`)
      .send({ roomId: room.id })
      .expect(200);
    return { room, task };
  };
  const cleanings = async (roomId: string) =>
    (await env.api().get('/api/data').expect(200)).body.cleanings?.[roomId] ?? [];

  it('every /me route: 401 without a session, 403 for the shared logins and admin', async () => {
    const routes = [
      ['get', '/api/me/day'],
      ['get', '/api/me/guide-reads'],
      ['put', '/api/me/guide-reads/x'],
      ['put', '/api/me/look'],
      ['put', '/api/me/tasks/x/done'],
      ['post', '/api/me/tasks/x/note'],
    ] as const;
    const shared = [await env.login(HOUSEKEEPER_PIN), await env.login(RECEPTION_PIN), env.api()];
    for (const [method, path] of routes) {
      await env.request()[method](path).send({}).expect(401);
      for (const agent of shared) await agent[method](path).send({}).expect(403);
    }
  });

  it('an archived member session is logged out on every route', async () => {
    const mari = await addMember('Mari', '4321');
    const task = await mop(mari.id);
    const agent = await env.login('4321');
    await env.api().patch(`/api/team/members/${mari.id}`).send({ archived: true }).expect(200);
    await agent.get('/api/me/day').expect(401);
    await agent.put(`/api/me/tasks/${task.id}/done`).send({ done: true }).expect(401);
    await agent.put('/api/me/look').send({ theme: 'dark' }).expect(401);
  });

  it('odd input → 400/404 and nothing changes', async () => {
    const mari = await addMember('Mari', '4321');
    const task = await mop(mari.id);
    const agent = await env.login('4321');
    const done = `/api/me/tasks/${task.id}/done`;
    for (const body of [{}, { done: 'yes' }, { done: 1 }, { done: null }, []])
      await agent.put(done).send(body).expect(400);
    await agent.put(done).set('Content-Type', 'application/json').send('{"done":').expect(400);
    await agent
      .put(`/api/me/tasks/${'x'.repeat(5000)}/done`)
      .send({ done: true })
      .expect(404);
    const note = `/api/me/tasks/${task.id}/note`;
    for (const text of ['   ', 'x'.repeat(501), 5])
      await agent.post(note).send({ text }).expect(400);
    // an ordinary task has no room to note
    await agent.post(note).send({ text: 'x' }).expect(400);
    const day = (await agent.get('/api/me/day').expect(200)).body;
    expect(day.tasks[0]).not.toHaveProperty('doneAt');
  });

  it('a task moved to another member is no longer reachable; /me/day reveals no PIN data', async () => {
    const mari = await addMember('Mari', '4321');
    const anna = await addMember('Anna', '5678');
    const task = await mop(mari.id);
    const agent = await env.login('4321');
    await env
      .api()
      .patch(`/api/team/days/${today}/tasks/${task.id}`)
      .send({ memberId: anna.id })
      .expect(200);
    await agent.put(`/api/me/tasks/${task.id}/done`).send({ done: true }).expect(404);
    const res = await agent.get('/api/me/day').expect(200);
    expect(res.body.tasks).toEqual([]);
    expect(res.body.member).toEqual({ id: mari.id, name: 'Mari' });
    expect(JSON.stringify(res.body)).not.toMatch(/pin|hash|Anna/i);
  });

  it('repeated and concurrent done on a cleaning task records one cleaning; repeated undo removes it only', async () => {
    const mari = await addMember('Mari', '4321');
    const { room, task } = await cleaningTask(mari.id);
    await env
      .api()
      .post(`/api/rooms/${room.id}/cleanings`)
      .send({ date: today, by: 'Olga' })
      .expect(201);
    const agent = await env.login('4321');
    const put = (done: boolean) => agent.put(`/api/me/tasks/${task.id}/done`).send({ done });
    for (const res of await Promise.all([put(true), put(true), put(true)]))
      expect(res.status).toBe(200);
    expect(await cleanings(room.id)).toHaveLength(2);
    await Promise.all([put(false), put(false)]);
    expect(await cleanings(room.id)).toEqual([{ date: today, by: 'Olga' }]);
  });

  it('PUT /me/look ignores other member fields', async () => {
    await addMember('Mari', '4321');
    const agent = await env.login('4321');
    await agent
      .put('/api/me/look')
      .send({ theme: 'dark', name: 'Boss', archived: true, salute: { off: true } })
      .expect(200);
    const me = (await agent.get('/api/auth/me').expect(200)).body.member;
    expect(me).toEqual({ id: me.id, name: 'Mari', look: { theme: 'dark' } });
    expect((await agent.get('/api/me/day').expect(200)).body.member).not.toHaveProperty('salute');
  });

  it('guides permission off → guide reads 403, the day still loads', async () => {
    await addMember('Mari', '4321');
    const agent = await env.login('4321');
    await env
      .api()
      .patch('/api/settings')
      .send({ rolePermissions: { housekeeper: ['daily'], reception: [] } })
      .expect(200);
    await agent.get('/api/me/guide-reads').expect(403);
    await agent.put('/api/me/guide-reads/x').expect(403);
    await agent.get('/api/me/day').expect(200);
  });
});
