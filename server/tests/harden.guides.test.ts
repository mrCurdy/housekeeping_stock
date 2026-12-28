import { localizeGuides, type GuideData, type GuideTopic } from '@app/shared';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { setup, type TestEnv } from './helpers';

/** JPEG magic bytes followed by markup: only the first bytes are checked. */
const POLYGLOT = Buffer.concat([
  Buffer.from([0xff, 0xd8, 0xff]),
  Buffer.from('<script>alert(1)</script>'),
]).toString('base64');

describe('H18 guides', () => {
  let env: TestEnv;

  beforeEach(async () => {
    env = await setup();
  });
  afterEach(async () => {
    await env.cleanup();
  });

  const guide = async (title = 'G') =>
    (await env.api().post('/api/guides').send({ title }).expect(201)).body as { id: string };
  const list = async () => (await env.api().get('/api/guides').expect(200)).body as GuideData;

  it.fails(
    '#212: text first written in the editor is shown to readers of other languages',
    async () => {
      const g = await guide();
      // as the client does: "New topic" (title only), then the text saved in the editor
      const topic = (
        await env
          .api()
          .post(`/api/guides/${g.id}/topics`)
          .send({ title: 'Кровати', text: '', lang: 'ru' })
          .expect(201)
      ).body as GuideTopic;
      await env
        .api()
        .patch(`/api/guide-topics/${topic.id}`)
        .send({ text: 'Заправить кровать', lang: 'ru' })
        .expect(200);

      const english = localizeGuides(await list(), 'en').topics[0]!;
      expect(english.text).toBe('Заправить кровать');
    },
  );

  it('an image is served as an image that the browser must not sniff', async () => {
    const up = await env
      .api()
      .post('/api/guide-images')
      .send({ full: POLYGLOT, thumb: POLYGLOT, w: 1, h: 1 })
      .expect(201);
    const got = await env.api().get(`/api/guide-images/${up.body.id}`).expect(200);
    expect(got.headers['content-type']).toBe('image/jpeg');
    expect(got.headers['x-content-type-options']).toBe('nosniff');
    await env.api().get(`/api/guide-images/${up.body.id}?size=full&size=thumb`).expect(200);
  });

  it('concurrent creates get distinct positions; a refused patch changes nothing', async () => {
    const g = await guide();
    await Promise.all([guide('A'), guide('B'), guide('C')]);
    const made = await Promise.all(
      ['1', '2', '3'].map((title) =>
        env.api().post(`/api/guides/${g.id}/topics`).send({ title }).expect(201),
      ),
    );
    const data = await list();
    expect(data.guides.map((x) => x.pos).sort()).toEqual([0, 1, 2, 3]);
    expect(data.topics.map((x) => x.pos).sort()).toEqual([0, 1, 2]);

    await env
      .api()
      .patch(`/api/guide-topics/${made[0]!.body.id}`)
      .send({ title: 'new', photos: [{ imageId: 'x', w: 0, h: 1 }] })
      .expect(400);
    expect(await list()).toEqual(data);

    // repeated and unknown ids in an order request keep every topic once
    const id = made[2]!.body.id as string;
    const ordered = await env
      .api()
      .put(`/api/guides/${g.id}/topics/order`)
      .send({ ids: [id, id, 'nope'] })
      .expect(200);
    expect(ordered.body).toHaveLength(3);
    expect(ordered.body[0].id).toBe(id);
    expect((ordered.body as GuideTopic[]).map((x) => x.pos)).toEqual([0, 1, 2]);
  });
});
