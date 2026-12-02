import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { addDays, formatDate, HISTORY_DAYS, todayLocal } from '@app/shared';
import { HOUSEKEEPER_PIN, RECEPTION_PIN, setup } from './helpers';

const ago = (n: number) => formatDate(addDays(todayLocal(), -n));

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

  it('admin /data has no team days older than teamFrom; ?full=1 has them', async () => {
    const ann = (await t.db.team.addMember('Bea')).id;
    const tpl = await t.db.team.addTemplate({
      title: 'Mop',
      description: '',
      minutes: 30,
      points: 30,
    });
    const old = ago(HISTORY_DAYS + 3);
    const edge = ago(HISTORY_DAYS + 2);
    await t.db.team.addDayTask(old, tpl.id, ann);
    await t.db.team.addDayTask(edge, tpl.id, ann);
    await t.db.team.setHours(ann, old, 8);
    const polled = (await t.api().get('/api/data').expect(200)).body;
    expect(Object.keys(polled.team.days)).toEqual([edge]);
    expect(polled.team.templates.map((x: { title: string }) => x.title)).toContain('Mop');
    expect(polled.team.schedule[ann]).toEqual({ [old]: 8 });
    const full = (await t.api().get('/api/data?full=1').expect(200)).body;
    expect(Object.keys(full.team.days).sort()).toEqual([old, edge]);
  });

  it('housekeeper /data?full=1 still has no team', async () => {
    const res = await (await t.login(HOUSEKEEPER_PIN)).get('/api/data?full=1').expect(200);
    expect(res.body).not.toHaveProperty('team');
    expect(res.body).toHaveProperty('items');
  });
});
