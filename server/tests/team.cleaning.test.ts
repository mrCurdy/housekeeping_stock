import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  addDays,
  CLEANING_TEMPLATE_ID,
  formatDate,
  todayLocal,
  type MyDayTask,
  type TaskTemplate,
  type TeamDayTask,
  type TeamMember,
} from '@app/shared';
import { HOUSEKEEPER_PIN, RECEPTION_PIN, setup, type TestEnv } from './helpers';

describe('Team: the built-in General cleaning task', () => {
  let env: TestEnv;
  const today = formatDate(todayLocal());
  // within the cleaning history window (older ones are pruned once a newer cleaning exists)
  const recent = formatDate(addDays(todayLocal(), -3));

  beforeEach(async () => {
    env = await setup();
  });
  afterEach(async () => {
    await env.cleanup();
  });

  const data = async () => (await env.api().get('/api/data').expect(200)).body;
  const addRoom = async (number: string) =>
    (await env.api().post('/api/rooms').send({ number }).expect(201)).body as { id: string };
  const addMember = async (name: string, pin: string) =>
    (await env.api().post('/api/team/members').send({ name, pin }).expect(201)).body as TeamMember;
  const plan = async (templateId: string, memberId?: string, date = today) =>
    (
      await env
        .api()
        .post(`/api/team/days/${date}/tasks`)
        .send({ templateId, ...(memberId && { memberId }) })
        .expect(201)
    ).body as TeamDayTask;
  const setRoom = (id: string, roomId: string | null, date = today) =>
    env.api().patch(`/api/team/days/${date}/tasks/${id}`).send({ roomId });

  it("the built-in template exists on a fresh DB and can't be deleted (409)", async () => {
    const templates = (await data()).team.templates as TaskTemplate[];
    expect(templates).toEqual([
      expect.objectContaining({ id: CLEANING_TEMPLATE_ID, kind: 'cleaning', single: true }),
    ]);
    await env.api().delete(`/api/team/templates/${CLEANING_TEMPLATE_ID}`).expect(409);
    // title/minutes editable; single can't be turned off
    const patched = (
      await env
        .api()
        .patch(`/api/team/templates/${CLEANING_TEMPLATE_ID}`)
        .send({ title: 'Deep clean', minutes: 90, single: false })
        .expect(200)
    ).body as TaskTemplate;
    expect(patched).toMatchObject({
      title: 'Deep clean',
      minutes: 90,
      kind: 'cleaning',
      single: true,
    });
  });

  it('admin sets a room on a cleaning task; unknown room 404; same room on another card that day 409; on an ordinary task 400', async () => {
    const room = await addRoom('101');
    const a = await plan(CLEANING_TEMPLATE_ID);
    const b = await plan(CLEANING_TEMPLATE_ID);
    expect(a).toMatchObject({ kind: 'cleaning', single: true });
    const set = (await setRoom(a.id, room.id).expect(200)).body as TeamDayTask;
    expect(set.roomId).toBe(room.id);
    await setRoom(b.id, 'nope').expect(404);
    await setRoom(b.id, room.id).expect(409);
    // the same room on another day is fine
    const tomorrow = await plan(CLEANING_TEMPLATE_ID, undefined, '2099-01-02');
    await setRoom(tomorrow.id, room.id, '2099-01-02').expect(200);
    const tpl = (
      await env.api().post('/api/team/templates').send({ title: 'Mop', minutes: 10, points: 10 })
    ).body as TaskTemplate;
    const ordinary = await plan(tpl.id);
    await setRoom(ordinary.id, room.id).expect(400);
    expect((await data()).team.days[today][0]).toMatchObject({ id: a.id, roomId: room.id });
    // null clears it, then b may take the room
    expect(((await setRoom(a.id, null).expect(200)).body as TeamDayTask).roomId).toBeUndefined();
    await setRoom(b.id, room.id).expect(200);
    // a done task's room can't be changed
    await env
      .api()
      .put(`/api/team/days/${today}/tasks/${b.id}/done`)
      .send({ done: true })
      .expect(200);
    await setRoom(b.id, null).expect(409);
  });

  it('member Done without a room → 409', async () => {
    const anna = await addMember('Anna', '2001');
    const task = await plan(CLEANING_TEMPLATE_ID, anna.id);
    const member = await env.login('2001');
    await member.put(`/api/me/tasks/${task.id}/done`).send({ done: true }).expect(409);
    await env
      .api()
      .put(`/api/team/days/${today}/tasks/${task.id}/done`)
      .send({ done: true })
      .expect(409);
    // a removed room counts as none
    const room = await addRoom('102');
    await setRoom(task.id, room.id).expect(200);
    await env.api().delete(`/api/rooms/${room.id}`).expect(204);
    await member.put(`/api/me/tasks/${task.id}/done`).send({ done: true }).expect(409);
  });

  it('member Done with a room records a cleaning (date, member name) and /data shows it; Undo removes exactly that cleaning', async () => {
    const anna = await addMember('Anna', '2001');
    const room = await addRoom('103');
    await env
      .api()
      .post(`/api/rooms/${room.id}/cleanings`)
      .send({ date: today, by: 'Maria' })
      .expect(201);
    const task = await plan(CLEANING_TEMPLATE_ID, anna.id);
    await setRoom(task.id, room.id).expect(200);
    const member = await env.login('2001');
    await member.put(`/api/me/tasks/${task.id}/done`).send({ done: true }).expect(200);
    expect((await data()).cleanings[room.id]).toEqual([
      { date: today, by: 'Anna' },
      { date: today, by: 'Maria' },
    ]);
    // ticking again doesn't record a second one
    await member.put(`/api/me/tasks/${task.id}/done`).send({ done: true }).expect(200);
    expect((await data()).cleanings[room.id]).toHaveLength(2);
    await member.put(`/api/me/tasks/${task.id}/done`).send({ done: false }).expect(200);
    expect((await data()).cleanings[room.id]).toEqual([{ date: today, by: 'Maria' }]);
    // the admin's tick of an unassigned task records 'Admin'
    const pool = await plan(CLEANING_TEMPLATE_ID);
    const other = await addRoom('104');
    await setRoom(pool.id, other.id).expect(200);
    await env
      .api()
      .put(`/api/team/days/${today}/tasks/${pool.id}/done`)
      .send({ done: true })
      .expect(200);
    expect((await data()).cleanings[other.id]).toEqual([{ date: today, by: 'Admin' }]);
  });

  it('POST /me/tasks/:id/note stores a room note with the member name; not own task → 404', async () => {
    const anna = await addMember('Anna', '2001');
    const maria = await addMember('Maria', '2002');
    const room = await addRoom('105');
    const task = await plan(CLEANING_TEMPLATE_ID, anna.id);
    await setRoom(task.id, room.id).expect(200);
    const member = await env.login('2001');
    // not done yet → 409
    await member.post(`/api/me/tasks/${task.id}/note`).send({ text: 'Fridge' }).expect(409);
    await member.put(`/api/me/tasks/${task.id}/done`).send({ done: true }).expect(200);
    const note = (
      await member
        .post(`/api/me/tasks/${task.id}/note`)
        .send({ text: ' Fridge broken ' })
        .expect(201)
    ).body;
    expect(note).toMatchObject({ date: today, by: 'Anna', text: 'Fridge broken' });
    expect((await data()).roomNotes[room.id]).toEqual([note]);
    await member.post(`/api/me/tasks/${task.id}/note`).send({ text: '' }).expect(400);
    const other = await env.login('2002');
    void maria;
    await other.post(`/api/me/tasks/${task.id}/note`).send({ text: 'x' }).expect(404);
  });

  it('GET /me/day returns room number, notes and lastCleaned (excluding the task own cleaning) for a cleaning task', async () => {
    const anna = await addMember('Anna', '2001');
    const room = await addRoom('106');
    await env
      .api()
      .post(`/api/rooms/${room.id}/cleanings`)
      .send({ date: recent, by: 'Maria', note: 'Old note' })
      .expect(201);
    const task = await plan(CLEANING_TEMPLATE_ID, anna.id);
    const bare = await plan(CLEANING_TEMPLATE_ID, anna.id);
    await setRoom(task.id, room.id).expect(200);
    const member = await env.login('2001');
    const find = async (id: string) =>
      ((await member.get('/api/me/day').expect(200)).body.tasks as MyDayTask[]).find(
        (t) => t.id === id,
      )!;
    const before = await find(task.id);
    expect(before.room).toMatchObject({
      id: room.id,
      number: '106',
      lastCleaned: { date: recent, by: 'Maria' },
      notes: [expect.objectContaining({ text: 'Old note', by: 'Maria' })],
    });
    expect((await find(bare.id)).room).toBeUndefined();
    await member.put(`/api/me/tasks/${task.id}/done`).send({ done: true }).expect(200);
    expect((await find(task.id)).room?.lastCleaned).toEqual({ date: recent, by: 'Maria' });
  });

  it('housekeeper without member / reception → 403 on the new routes', async () => {
    const room = await addRoom('107');
    const task = await plan(CLEANING_TEMPLATE_ID);
    for (const pin of [HOUSEKEEPER_PIN, RECEPTION_PIN]) {
      const agent = await env.login(pin);
      await agent
        .patch(`/api/team/days/${today}/tasks/${task.id}`)
        .send({ roomId: room.id })
        .expect(403);
      await agent.post(`/api/me/tasks/${task.id}/note`).send({ text: 'x' }).expect(403);
    }
  });
});
