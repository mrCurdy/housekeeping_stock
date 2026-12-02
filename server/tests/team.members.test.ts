import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ADMIN_PIN, HOUSEKEEPER_PIN, RECEPTION_PIN, setup, type TestEnv } from './helpers';

describe('Team members and personal PINs', () => {
  let env: TestEnv;

  beforeEach(async () => {
    env = await setup();
  });
  afterEach(async () => {
    await env.cleanup();
  });

  const addMember = async (name: string, pin: string) =>
    (await env.api().post('/api/team/members').send({ name, pin }).expect(201)).body as {
      id: string;
      name: string;
    };

  it('admin creates a member, login with its PIN → /me has role housekeeper and member', async () => {
    const mari = await addMember('Mari', '4321');
    expect(mari).toEqual({ id: expect.any(String), name: 'Mari' });
    const agent = await env.login('4321');
    expect((await agent.get('/api/auth/me').expect(200)).body).toEqual({
      role: 'housekeeper',
      member: { id: mari.id, name: 'Mari' },
    });
    // a rename shows at once
    await env.api().patch(`/api/team/members/${mari.id}`).send({ name: 'Mari K' }).expect(200);
    expect((await agent.get('/api/auth/me').expect(200)).body.member.name).toBe('Mari K');
    // housekeeper pages apply
    await agent.get('/api/data').expect(200);
    // the shared PINs still have no member
    const hk = await env.login(HOUSEKEEPER_PIN);
    expect((await hk.get('/api/auth/me').expect(200)).body).toEqual({ role: 'housekeeper' });
  });

  it('member PIN equal to a role PIN or another member’s → 400', async () => {
    const mari = await addMember('Mari', '4321');
    for (const [pin, who] of [
      [ADMIN_PIN, 'admin'],
      [HOUSEKEEPER_PIN, 'housekeeper'],
      [RECEPTION_PIN, 'reception'],
      ['4321', 'member'],
    ] as const) {
      const res = await env.api().post('/api/team/members').send({ name: 'Anna', pin }).expect(400);
      expect(res.body.error.details).toEqual({ pinTakenBy: who });
    }
    // archived members' PINs stay taken
    await env.api().patch(`/api/team/members/${mari.id}`).send({ archived: true }).expect(200);
    await env.api().post('/api/team/members').send({ name: 'Anna', pin: '4321' }).expect(400);
    const anna = await addMember('Anna', '5678');
    const res = await env
      .api()
      .put(`/api/team/members/${anna.id}/pin`)
      .send({ pin: '4321' })
      .expect(400);
    expect(res.body.error.details).toEqual({ pinTakenBy: 'member' });
    // own PIN again is fine
    await env.api().put(`/api/team/members/${anna.id}/pin`).send({ pin: '5678' }).expect(204);
    await env.api().put('/api/team/members/nope/pin').send({ pin: '9876' }).expect(404);
  });

  it('PUT /auth/pins with a member’s PIN → 400', async () => {
    await addMember('Mari', '4321');
    const res = await env
      .api()
      .put('/api/auth/pins')
      .send({ role: 'reception', pin: '4321' })
      .expect(400);
    expect(res.body.error.details).toEqual({ pinTakenBy: 'member' });
    const other = await env
      .api()
      .put('/api/auth/pins')
      .send({ role: 'reception', pin: HOUSEKEEPER_PIN })
      .expect(400);
    expect(other.body.error.details).toEqual({ pinTakenBy: 'housekeeper' });
  });

  it('archive logs the member out and their PIN no longer logs in', async () => {
    const mari = await addMember('Mari', '4321');
    const agent = await env.login('4321');
    const res = await env
      .api()
      .patch(`/api/team/members/${mari.id}`)
      .send({ archived: true })
      .expect(200);
    expect(res.body).toEqual({ id: mari.id, name: 'Mari', archived: true });
    await agent.get('/api/auth/me').expect(401);
    await env.request().post('/api/auth/login').send({ pin: '4321' }).expect(401);
    // back from the archive: the PIN works again
    await env.api().patch(`/api/team/members/${mari.id}`).send({ archived: false }).expect(200);
    await env.login('4321');
    await env.api().patch('/api/team/members/nope').send({ name: 'X' }).expect(404);
  });

  it('PIN change logs them out', async () => {
    const mari = await addMember('Mari', '4321');
    const agent = await env.login('4321');
    await env.api().put(`/api/team/members/${mari.id}/pin`).send({ pin: '9876' }).expect(204);
    await agent.get('/api/auth/me').expect(401);
    await env.request().post('/api/auth/login').send({ pin: '4321' }).expect(401);
    const again = await env.login('9876');
    expect((await again.get('/api/auth/me').expect(200)).body.member.id).toBe(mari.id);
  });

  it('delete with day tasks → 409, without → 204', async () => {
    const mari = await addMember('Mari', '4321');
    const anna = await addMember('Anna', '5678');
    const template = await env.db.team.addTemplate({
      title: 'Windows',
      description: '',
      minutes: 30,
      points: 30,
    });
    await env.db.team.addDayTask('2026-12-02', template.id, mari.id);
    await env.db.team.setHours(anna.id, '2026-12-02', 8);
    const res = await env.api().delete(`/api/team/members/${mari.id}`).expect(409);
    expect(res.body.error.code).toBe('CONFLICT');
    const annaAgent = await env.login('5678');
    await env.api().delete(`/api/team/members/${anna.id}`).expect(204);
    await annaAgent.get('/api/auth/me').expect(401);
    await env.request().post('/api/auth/login').send({ pin: '5678' }).expect(401);
    // the PIN is free again
    await addMember('Eva', '5678');
    const team = (await env.db.snapshot()).team!;
    expect(team.members.map((m) => m.name)).toEqual(['Mari', 'Eva']);
    expect(team.schedule[anna.id]).toBeUndefined();
    await env.api().delete(`/api/team/members/${anna.id}`).expect(404);
  });

  it('PUT /team/members/order reorders', async () => {
    const mari = await addMember('Mari', '4321');
    const anna = await addMember('Anna', '5678');
    const res = await env
      .api()
      .put('/api/team/members/order')
      .send({ ids: [anna.id, mari.id] })
      .expect(200);
    expect(res.body.map((m: { name: string }) => m.name)).toEqual(['Anna', 'Mari']);
  });

  it('housekeeper PIN change keeps member sessions', async () => {
    await addMember('Mari', '4321');
    const agent = await env.login('4321');
    const hk = await env.login(HOUSEKEEPER_PIN);
    await env.api().put('/api/auth/pins').send({ role: 'housekeeper', pin: '2468' }).expect(204);
    await hk.get('/api/auth/me').expect(401);
    expect((await agent.get('/api/auth/me').expect(200)).body.member.name).toBe('Mari');
  });

  it('reception and housekeeper get 403 on /team/members', async () => {
    const mari = await addMember('Mari', '4321');
    const member = await env.login('4321');
    for (const pin of [HOUSEKEEPER_PIN, RECEPTION_PIN]) {
      const w = await env.login(pin);
      for (const res of [
        await w.post('/api/team/members').send({ name: 'X', pin: '8642' }),
        await w.patch(`/api/team/members/${mari.id}`).send({ name: 'X' }),
        await w.put(`/api/team/members/${mari.id}/pin`).send({ pin: '8642' }),
        await w.delete(`/api/team/members/${mari.id}`),
        await w.put('/api/team/members/order').send({ ids: [] }),
      ])
        expect(res.status).toBe(403);
    }
    await member.post('/api/team/members').send({ name: 'X', pin: '8642' }).expect(403);
  });

  it('PATCH salute stored and in /me/day; housekeeper can’t PATCH (403)', async () => {
    const anna = await addMember('Anna', '4321');
    const res = await env
      .api()
      .patch(`/api/team/members/${anna.id}`)
      .send({ salute: { text: ' Super, Anna! ', colors: 'gold', off: false } })
      .expect(200);
    expect(res.body).toEqual({
      id: anna.id,
      name: 'Anna',
      salute: { text: 'Super, Anna!', colors: 'gold' },
    });
    // a rename keeps the salute
    await env.api().patch(`/api/team/members/${anna.id}`).send({ name: 'Anna K' }).expect(200);
    const member = await env.login('4321');
    expect((await member.get('/api/me/day').expect(200)).body.member).toEqual({
      id: anna.id,
      name: 'Anna K',
      salute: { text: 'Super, Anna!', colors: 'gold' },
    });
    // backups carry it
    const data = (await env.api().get('/api/data').expect(200)).body;
    expect(data.team.members[0].salute).toEqual({ text: 'Super, Anna!', colors: 'gold' });
    // text too long / unknown colour set → 400
    await env
      .api()
      .patch(`/api/team/members/${anna.id}`)
      .send({ salute: { text: 'x'.repeat(13) } })
      .expect(400);
    await env
      .api()
      .patch(`/api/team/members/${anna.id}`)
      .send({ salute: { colors: 'neon' } })
      .expect(400);
    // theme + empty text clears it
    const cleared = await env
      .api()
      .patch(`/api/team/members/${anna.id}`)
      .send({ salute: { text: '', colors: 'theme' } })
      .expect(200);
    expect(cleared.body).toEqual({ id: anna.id, name: 'Anna K' });
    // housekeeper (shared PIN) and the member themselves can't
    for (const w of [await env.login(HOUSEKEEPER_PIN), member])
      await w
        .patch(`/api/team/members/${anna.id}`)
        .send({ salute: { off: true } })
        .expect(403);
  });

  it('after restoring a backup without member X, X’s PIN is free for a new member', async () => {
    const x = await addMember('Xena', '4321');
    const backup = (await env.api().get('/api/data').expect(200)).body;
    const withoutX = { ...backup, team: { ...backup.team, members: [] } };
    await env.api().post('/api/restore').send(withoutX).expect(200);
    expect(x.id).toBeTruthy();
    const mari = await addMember('Mari', '4321');
    const agent = await env.login('4321');
    expect((await agent.get('/api/auth/me').expect(200)).body.member.id).toBe(mari.id);
  });
});
