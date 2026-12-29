import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { HOUSEKEEPER_PIN, setup, type TestEnv } from './helpers';

describe('team level thresholds (settings.teamLevels)', () => {
  let env: TestEnv;

  beforeEach(async () => {
    env = await setup();
  });
  afterEach(async () => {
    await env.cleanup();
  });

  const patch = (teamLevels: unknown) => env.api().patch('/api/settings').send({ teamLevels });

  it('PATCH /settings teamLevels stored, silver ≥ gold → 400, default not stored', async () => {
    const res = await patch({ silver: 50, gold: 80 }).expect(200);
    expect(res.body.teamLevels).toEqual({ silver: 50, gold: 80 });
    let data = (await env.api().get('/api/data').expect(200)).body;
    expect(data.settings.teamLevels).toEqual({ silver: 50, gold: 80 });

    await patch({ silver: 80, gold: 80 }).expect(400);
    await patch({ silver: 90, gold: 80 }).expect(400);
    await patch({ silver: 0, gold: 80 }).expect(400);

    const reset = await patch({ silver: 60, gold: 85 }).expect(200);
    expect(reset.body.teamLevels).toBeUndefined();
    data = (await env.api().get('/api/data').expect(200)).body;
    expect(data.settings.teamLevels).toBeUndefined();
  });

  it('staff may not change them', async () => {
    const h = await env.login(HOUSEKEEPER_PIN);
    await h
      .patch('/api/settings')
      .send({ teamLevels: { silver: 50, gold: 80 } })
      .expect(403);
  });

  it('My day uses the stored thresholds', async () => {
    const member = (
      await env.api().post('/api/team/members').send({ name: 'Anna', pin: '2001' }).expect(201)
    ).body as { id: string };
    await patch({ silver: 40, gold: 70 }).expect(200);
    const anna = await env.login('2001');
    const day = (await anna.get('/api/me/day').expect(200)).body;
    expect(day.member.id).toBe(member.id);
    expect(day.levels).toEqual({ silver: 40, gold: 70 });
  });

  it('a backup keeps valid thresholds, drops default ones and refuses invalid ones', async () => {
    const data = (await env.api().get('/api/data').expect(200)).body;
    await env
      .api()
      .post('/api/restore')
      .send({ ...data, settings: { teamLevels: { silver: 30, gold: 75 } } })
      .expect(200);
    expect((await env.api().get('/api/data')).body.settings.teamLevels).toEqual({
      silver: 30,
      gold: 75,
    });
    await env
      .api()
      .post('/api/restore')
      .send({ ...data, settings: { teamLevels: { silver: 90, gold: 75 } } })
      .expect(400);
    await env
      .api()
      .post('/api/restore')
      .send({ ...data, settings: { teamLevels: { silver: 60, gold: 85 } } })
      .expect(200);
    expect((await env.api().get('/api/data')).body.settings.teamLevels).toBeUndefined();
  });
});
