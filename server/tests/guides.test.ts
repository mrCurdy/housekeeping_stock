import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { HOUSEKEEPER_PIN, RECEPTION_PIN, setup, type TestEnv } from './helpers';

const JPEG_FULL = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46]);
const JPEG_THUMB = Buffer.from([0xff, 0xd8, 0xff, 0xdb, 0x00, 0x05]);
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]);
const WEBP = Buffer.concat([
  Buffer.from('RIFF'),
  Buffer.alloc(4),
  Buffer.from('WEBP'),
  Buffer.from([0x00]),
]);

const imageBody = (full = JPEG_FULL, thumb = JPEG_THUMB) => ({
  full: full.toString('base64'),
  thumb: thumb.toString('base64'),
  w: 1200,
  h: 900,
});

describe('Guides API', () => {
  let env: TestEnv;

  beforeEach(async () => {
    env = await setup();
  });
  afterEach(async () => {
    await env.cleanup();
  });

  const createGuide = async (title: string, lang?: string) =>
    (
      await env
        .api()
        .post('/api/guides')
        .send({ title, ...(lang && { lang }) })
        .expect(201)
    ).body;
  const createTopic = async (guideId: string, title: string, text = '', lang?: string) =>
    (
      await env
        .api()
        .post(`/api/guides/${guideId}/topics`)
        .send({ title, text, ...(lang && { lang }) })
        .expect(201)
    ).body as { id: string; [key: string]: unknown };

  it('housekeeper reads guides, reception is off, only admin edits', async () => {
    const hk = await env.login(HOUSEKEEPER_PIN);
    const rec = await env.login(RECEPTION_PIN);
    await env.request().get('/api/guides').expect(401);
    await hk.get('/api/guides').expect(200);
    const denied = await rec.get('/api/guides').expect(403);
    expect(denied.body.error.code).toBe('FORBIDDEN');

    const guide = await createGuide('Cleaning');
    const topic = await createTopic(guide.id, 'Beds');

    expect((await hk.get('/api/guides').expect(200)).body.guides).toEqual([guide]);
    await hk.get('/api/guide-images/nope').expect(404);
    await rec.get('/api/guide-images/nope').expect(403);

    for (const agent of [hk, rec]) {
      for (const send of [
        () => agent.post('/api/guides').send({ title: 'X' }),
        () => agent.patch(`/api/guides/${guide.id}`).send({ title: 'X' }),
        () => agent.delete(`/api/guides/${guide.id}`),
        () => agent.put('/api/guides/order').send({ ids: [] }),
        () => agent.post(`/api/guides/${guide.id}/topics`).send({ title: 'X' }),
        () => agent.put(`/api/guides/${guide.id}/topics/order`).send({ ids: [] }),
        () => agent.patch(`/api/guide-topics/${topic.id}`).send({ text: 'X' }),
        () => agent.delete(`/api/guide-topics/${topic.id}`),
        () => agent.post('/api/guide-images').send(imageBody()),
      ]) {
        const res = await send().expect(403);
        expect(res.body.error.code).toBe('FORBIDDEN');
      }
    }
  });

  it('creates, patches, orders and deletes guides and topics; 404 for unknown ids', async () => {
    const g1 = await createGuide('Cleaning', 'en');
    expect(g1).toEqual({
      id: expect.any(String),
      title: 'Cleaning',
      titles: { en: 'Cleaning' },
      pos: 0,
    });
    const g2 = await createGuide('Kitchen');
    expect(g2.pos).toBe(1);

    const patched = await env
      .api()
      .patch(`/api/guides/${g1.id}`)
      .send({ title: 'Siivous', lang: 'et' })
      .expect(200);
    expect(patched.body).toEqual({
      ...g1,
      titles: { en: 'Cleaning', et: 'Siivous' },
    });
    const ordered = await env
      .api()
      .put('/api/guides/order')
      .send({ ids: [g2.id, g1.id] })
      .expect(200);
    const guideIds = (list: { id: string }[]) => list.map((g) => g.id);
    const guidePos = (list: { pos: number }[]) => list.map((g) => g.pos);
    expect(guideIds(ordered.body)).toEqual([g2.id, g1.id]);
    expect(guidePos(ordered.body)).toEqual([0, 1]);

    const t1 = (await createTopic(g1.id, 'Beds', 'Make them', 'en')) as {
      id: string;
      revisedAt: string;
    };
    expect(t1).toEqual({
      id: expect.any(String),
      guideId: g1.id,
      title: 'Beds',
      titles: { en: 'Beds' },
      text: 'Make them',
      texts: { en: 'Make them' },
      photos: [],
      revisedAt: expect.any(String),
      pos: 0,
    });
    const t2 = await createTopic(g1.id, 'Bath');
    expect(t2.pos).toBe(1);

    // a small fix keeps revisedAt; a normal save moves it
    const fixed = await env
      .api()
      .patch(`/api/guide-topics/${t1.id}`)
      .send({ text: 'Small fix', minor: true })
      .expect(200);
    expect(fixed.body.text).toBe('Small fix');
    expect(fixed.body.revisedAt).toBe(t1.revisedAt);
    await new Promise((resolve) => setTimeout(resolve, 10));
    const changed = await env
      .api()
      .patch(`/api/guide-topics/${t1.id}`)
      .send({
        photos: [{ imageId: 'img-1', caption: 'Folded', w: 800, h: 600, tone: 'do' }],
        checklist: [{ id: 'p1', text: 'Check' }],
      })
      .expect(200);
    expect(changed.body.photos[0]).toMatchObject({
      imageId: 'img-1',
      caption: 'Folded',
      tone: 'do',
    });
    expect(changed.body.checklist).toEqual([{ id: 'p1', text: 'Check' }]);
    expect(changed.body.revisedAt > t1.revisedAt).toBe(true);

    const tOrdered = await env
      .api()
      .put(`/api/guides/${g1.id}/topics/order`)
      .send({ ids: [t2.id, t1.id] })
      .expect(200);
    expect(guideIds(tOrdered.body)).toEqual([t2.id, t1.id]);

    const all = (await env.api().get('/api/guides').expect(200)).body;
    expect(guideIds(all.guides)).toEqual([g2.id, g1.id]);
    expect(guideIds(all.topics)).toEqual([t2.id, t1.id]);

    // 404s
    await env.api().post('/api/guides/nope/topics').send({ title: 'X' }).expect(404);
    await env.api().patch('/api/guides/nope').send({ title: 'X' }).expect(404);
    await env.api().delete('/api/guides/nope').expect(404);
    await env.api().put('/api/guides/nope/topics/order').send({ ids: [] }).expect(404);
    await env.api().patch('/api/guide-topics/nope').send({ text: 'X' }).expect(404);
    await env.api().delete('/api/guide-topics/nope').expect(404);

    // 400s
    await env.api().post('/api/guides').send({ title: '' }).expect(400);
    await env.api().put('/api/guides/order').send({ ids: 'nope' }).expect(400);

    await env.api().delete(`/api/guide-topics/${t1.id}`).expect(204);
    await env.api().delete(`/api/guide-topics/${t1.id}`).expect(404);
    await env.api().delete(`/api/guides/${g1.id}`).expect(204);
    await env.api().delete(`/api/guides/${g1.id}`).expect(404);
    const after = (await env.api().get('/api/guides').expect(200)).body;
    expect(guideIds(after.guides)).toEqual([g2.id]);
    expect(after.topics).toEqual([]);
  });

  it('images round-trip full and thumb with an immutable private cache header', async () => {
    const hk = await env.login(HOUSEKEEPER_PIN);
    const rec = await env.login(RECEPTION_PIN);

    for (const [full, thumb, mime] of [
      [JPEG_FULL, JPEG_THUMB, 'image/jpeg'],
      [PNG, PNG, 'image/png'],
      [WEBP, WEBP, 'image/webp'],
    ] as const) {
      const up = await env.api().post('/api/guide-images').send(imageBody(full, thumb)).expect(201);
      expect(up.body).toEqual({ id: expect.any(String), w: 1200, h: 900 });
      const id = up.body.id as string;

      const got = await hk.get(`/api/guide-images/${id}`).expect(200);
      expect(got.headers['content-type']).toMatch(new RegExp(`^${mime}`));
      expect(got.headers['cache-control']).toBe('private, max-age=31536000, immutable');
      expect(Buffer.from(got.body)).toEqual(full);

      const small = await env.api().get(`/api/guide-images/${id}?size=thumb`).expect(200);
      expect(small.headers['content-type']).toMatch(new RegExp(`^${mime}`));
      expect(small.headers['cache-control']).toBe('private, max-age=31536000, immutable');
      expect(Buffer.from(small.body)).toEqual(thumb);

      if (mime === 'image/jpeg') await rec.get(`/api/guide-images/${id}`).expect(403);
    }
    await env.api().get('/api/guide-images/unknown').expect(404);
    await env.api().get('/api/guide-images/unknown?size=thumb').expect(404);
  });

  it('rejects bytes that are not JPEG/PNG/WebP, mismatched formats and full images over 8 MB', async () => {
    const bad = await env
      .api()
      .post('/api/guide-images')
      .send(imageBody(Buffer.from('not an image'), JPEG_THUMB))
      .expect(400);
    expect(bad.body.error.code).toBe('BAD_REQUEST');
    await env
      .api()
      .post('/api/guide-images')
      .send(imageBody(JPEG_FULL, Buffer.from([1, 2, 3])))
      .expect(400);
    await env.api().post('/api/guide-images').send(imageBody(JPEG_FULL, PNG)).expect(400);
    await env.api().post('/api/guide-images').send({ full: '', thumb: '', w: 1, h: 1 }).expect(400);
    await env
      .api()
      .post('/api/guide-images')
      .send({ ...imageBody(), w: 0 })
      .expect(400);

    const big = Buffer.alloc(8 * 1024 * 1024 + 1);
    big[0] = 0xff;
    big[1] = 0xd8;
    big[2] = 0xff;
    const res = await env
      .api()
      .post('/api/guide-images')
      .send(imageBody(big, JPEG_THUMB))
      .expect(400);
    expect(res.body.error.message).toMatch(/8 MB/);
  });

  it('GET /data?full=1 carries guide text for Backup; POST /restore accepts and keeps it', async () => {
    const guide = await createGuide('Cleaning');
    await createTopic(guide.id, 'Beds', 'Make them');
    const guides = (await env.api().get('/api/guides').expect(200)).body;

    expect((await env.api().get('/api/data').expect(200)).body).not.toHaveProperty('guides');

    const full = (await env.api().get('/api/data?full=1').expect(200)).body;
    expect(full.guides).toEqual(guides);

    const hk = await env.login(HOUSEKEEPER_PIN);
    expect((await hk.get('/api/data?full=1').expect(200)).body.guides).toEqual(guides);
    const rec = await env.login(RECEPTION_PIN);
    expect((await rec.get('/api/data?full=1').expect(200)).body).not.toHaveProperty('guides');

    // a restore with guides replaces the text
    const replaced = {
      ...full,
      guides: {
        guides: [{ id: 'g-new', title: 'New', pos: 0 }],
        topics: [
          {
            id: 't-new',
            guideId: 'g-new',
            title: 'Topic',
            text: 'Read',
            photos: [],
            revisedAt: '2026-12-02T10:00:00.000Z',
            pos: 0,
          },
        ],
      },
    };
    await env.api().post('/api/restore').send(replaced).expect(200);
    expect((await env.api().get('/api/guides').expect(200)).body).toEqual(replaced.guides);

    // a restore without guides (an old backup) keeps the stored guides
    const { guides: _omit, ...oldBackup } = full;
    await env.api().post('/api/restore').send(oldBackup).expect(200);
    expect((await env.api().get('/api/guides').expect(200)).body).toEqual(replaced.guides);
  });
});
