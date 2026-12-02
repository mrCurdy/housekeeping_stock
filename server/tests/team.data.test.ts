import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { HOUSEKEEPER_PIN, RECEPTION_PIN, setup } from './helpers';

describe('GET /data and the team', () => {
  let t: Awaited<ReturnType<typeof setup>>;
  beforeAll(async () => {
    t = await setup();
    await t.db.team.addMember('Ann');
  });
  afterAll(() => t.cleanup());

  it('GET /data has team for admin, not for housekeeper or reception', async () => {
    const admin = await t.api().get('/api/data').expect(200);
    expect(admin.body.team.members).toEqual([{ id: expect.any(String), name: 'Ann' }]);
    for (const pin of [HOUSEKEEPER_PIN, RECEPTION_PIN]) {
      const res = await (await t.login(pin)).get('/api/data').expect(200);
      expect(res.body).not.toHaveProperty('team');
      expect(res.body).toHaveProperty('items');
    }
  });
});
