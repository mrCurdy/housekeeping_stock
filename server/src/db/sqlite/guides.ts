import { randomUUID } from 'node:crypto';
import {
  cleanNames,
  createdName,
  normalizeGuides,
  type Guide,
  type GuidePhoto,
  type GuidePoint,
  type GuideTopic,
  type NameLang,
} from '@app/shared';
import type { GuideRepo } from '../types';
import {
  type Ctx,
  createRows,
  type GuideRow,
  type GuideTopicRow,
  namesJson,
  toGuide,
  toTopic,
} from './rows';

/** Guides, their topics and photo albums; read marks per member. */
export function createGuides(ctx: Ctx): GuideRepo {
  const { all, get, run, prepare, write } = ctx;
  const { readGuides, usedGuideImages, cleanupGuideImages } = createRows(ctx);

  const nextGuidePos = () =>
    get<{ n: number }>('SELECT COALESCE(MAX(pos) + 1, 0) AS n FROM guides')!.n;
  const nextTopicPos = (guideId: string) =>
    get<{ n: number }>(
      'SELECT COALESCE(MAX(pos) + 1, 0) AS n FROM guide_topics WHERE guide_id = ?',
      guideId,
    )!.n;
  const hasGuide = (id: string) => !!get('SELECT 1 FROM guides WHERE id = ?', id);
  const readGuideRow = (id: string) => {
    const row = get<GuideRow>('SELECT * FROM guides WHERE id = ?', id);
    return row ? toGuide(row) : null;
  };
  const readTopicRow = (id: string) => {
    const row = get<GuideTopicRow>('SELECT * FROM guide_topics WHERE id = ?', id);
    return row ? toTopic(row) : null;
  };
  /** Normalizes one topic (drops blank photos/points, cleans names) through the shared rule. */
  const cleanTopic = (guideId: string, topic: GuideTopic): GuideTopic =>
    normalizeGuides({
      guides: [{ id: guideId, title: '', pos: 0 }],
      topics: [topic],
    }).topics[0]!;

  const insertTopic = (topic: GuideTopic) =>
    run(
      `INSERT INTO guide_topics (id, guide_id, title, titles, text, texts, photos, checklist, revised_at, pos)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      topic.id,
      topic.guideId,
      topic.title,
      namesJson(topic.titles),
      topic.text,
      namesJson(topic.texts),
      JSON.stringify(topic.photos),
      topic.checklist?.length ? JSON.stringify(topic.checklist) : null,
      topic.revisedAt,
      topic.pos,
    );

  /** Renames a `title`/`titles` pair in `lang` (only that version) or without `lang` (the base). */
  const retitle = <T extends { title: string; titles?: Guide['titles'] }>(
    entity: T,
    title: string | undefined,
    lang?: NameLang,
  ): T => {
    if (title === undefined) return entity;
    const { titles, ...rest } = entity;
    const next = { ...rest } as T;
    let versions = titles;
    if (lang) versions = { ...versions, [lang]: title };
    else next.title = title;
    const clean = cleanNames(versions);
    return { ...next, ...(clean && { titles: clean }) };
  };
  /**
   * Changes `text`/`texts` in `lang` (only that version) or without `lang` (the base). An empty
   * base is filled too: it is what the languages without a version show.
   */
  const retext = <T extends { text: string; texts?: Guide['titles'] }>(
    entity: T,
    text: string | undefined,
    lang?: NameLang,
  ): T => {
    if (text === undefined) return entity;
    const { texts, ...rest } = entity;
    const next = { ...rest } as T;
    let versions = texts;
    if (lang) versions = { ...versions, [lang]: text };
    if (!lang || !next.text) next.text = text;
    const clean = cleanNames(versions);
    return { ...next, ...(clean && { texts: clean }) };
  };

  const topicsOfGuide = (guideId: string): GuideTopic[] =>
    all<GuideTopicRow>('SELECT * FROM guide_topics WHERE guide_id = ? ORDER BY pos', guideId)
      .map(toTopic)
      .map((t) => cleanTopic(guideId, t));

  return {
    async list() {
      return readGuides();
    },

    async createGuide(input) {
      return write(() => {
        const created = createdName(input.title, input.lang);
        const guide: Guide = {
          id: randomUUID(),
          title: created.name,
          ...(created.names && { titles: created.names }),
          pos: nextGuidePos(),
        };
        run(
          'INSERT INTO guides (id, title, titles, pos) VALUES (?, ?, ?, ?)',
          guide.id,
          guide.title,
          namesJson(guide.titles),
          guide.pos,
        );
        return guide;
      });
    },

    async patchGuide(id, input) {
      return write(() => {
        const old = readGuideRow(id);
        if (!old) return null;
        const next = retitle(old, input.title, input.lang);
        run(
          'UPDATE guides SET title = ?, titles = ? WHERE id = ?',
          next.title,
          namesJson(next.titles),
          id,
        );
        return next;
      });
    },

    async deleteGuide(id) {
      return write(() => {
        if (!hasGuide(id)) return false;
        run(
          'DELETE FROM guide_reads WHERE topic_id IN (SELECT id FROM guide_topics WHERE guide_id = ?)',
          id,
        );
        const images = usedGuideImages();
        run('DELETE FROM guide_topics WHERE guide_id = ?', id);
        run('DELETE FROM guides WHERE id = ?', id);
        cleanupGuideImages(images);
        return true;
      });
    },

    async orderGuides(ids) {
      return write(() => {
        const rows = all<GuideRow>('SELECT * FROM guides ORDER BY pos').map(toGuide);
        const rank = new Map(ids.map((id, n) => [id, n]));
        const sorted = [...rows].sort(
          (a, b) => (rank.get(a.id) ?? Infinity) - (rank.get(b.id) ?? Infinity),
        );
        const stmt = prepare('UPDATE guides SET pos = ? WHERE id = ?');
        sorted.forEach((g, pos) => stmt.run(pos, g.id));
        return readGuides().guides;
      });
    },

    async createTopic(guideId, input) {
      return write(() => {
        if (!hasGuide(guideId)) return null;
        const created = createdName(input.title, input.lang);
        const texts =
          input.lang && input.text ? cleanNames({ [input.lang]: input.text }) : undefined;
        const topic = cleanTopic(guideId, {
          id: randomUUID(),
          guideId,
          title: created.name,
          ...(created.names && { titles: created.names }),
          text: input.text,
          ...(texts && { texts }),
          photos: [],
          revisedAt: new Date().toISOString(),
          pos: nextTopicPos(guideId),
        });
        insertTopic(topic);
        return topic;
      });
    },

    async patchTopic(id, input) {
      return write(() => {
        const old = readTopicRow(id);
        if (!old) return null;
        let next = retitle(old, input.title, input.lang);
        next = retext(next, input.text, input.lang);
        if (input.photos !== undefined)
          next.photos = input.photos.map((p) => ({ ...p }) as GuidePhoto);
        if (input.checklist !== undefined) {
          const { checklist: _old, ...rest } = next;
          const checklist = input.checklist.map((p) => ({ ...p }) as GuidePoint);
          next = { ...rest, ...(checklist.length > 0 && { checklist }) };
        }
        const changed =
          input.title !== undefined ||
          input.text !== undefined ||
          input.photos !== undefined ||
          input.checklist !== undefined;
        if (changed && !input.minor) next.revisedAt = new Date().toISOString();
        next = cleanTopic(old.guideId, next);
        const images = usedGuideImages();
        run(
          `UPDATE guide_topics SET title = ?, titles = ?, text = ?, texts = ?, photos = ?,
           checklist = ?, revised_at = ?, pos = ? WHERE id = ?`,
          next.title,
          namesJson(next.titles),
          next.text,
          namesJson(next.texts),
          JSON.stringify(next.photos),
          next.checklist?.length ? JSON.stringify(next.checklist) : null,
          next.revisedAt,
          next.pos,
          id,
        );
        if (input.photos !== undefined) cleanupGuideImages(images);
        return next;
      });
    },

    async deleteTopic(id) {
      return write(() => {
        const images = usedGuideImages();
        if (!run('DELETE FROM guide_topics WHERE id = ?', id).changes) return false;
        run('DELETE FROM guide_reads WHERE topic_id = ?', id);
        cleanupGuideImages(images);
        return true;
      });
    },

    async orderTopics(guideId, ids) {
      return write(() => {
        if (!hasGuide(guideId)) return null;
        const rows = all<GuideTopicRow>(
          'SELECT * FROM guide_topics WHERE guide_id = ? ORDER BY pos',
          guideId,
        );
        const rank = new Map(ids.map((id, n) => [id, n]));
        const sorted = [...rows].sort(
          (a, b) => (rank.get(a.id) ?? Infinity) - (rank.get(b.id) ?? Infinity),
        );
        const stmt = prepare('UPDATE guide_topics SET pos = ? WHERE id = ?');
        sorted.forEach((t, pos) => stmt.run(pos, t.id));
        return topicsOfGuide(guideId);
      });
    },

    async addImage(input) {
      return write(() => {
        const id = randomUUID();
        run(
          `INSERT INTO guide_images (id, mime, w, h, data, thumb, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
          id,
          input.mime,
          input.w,
          input.h,
          Buffer.from(input.data),
          Buffer.from(input.thumb),
          new Date().toISOString(),
        );
        return { id, w: input.w, h: input.h };
      });
    },

    async getImage(id, size = 'full') {
      const row = get<{ mime: string; data: Buffer }>(
        `SELECT mime, ${size === 'thumb' ? 'thumb' : 'data'} AS data FROM guide_images WHERE id = ?`,
        id,
      );
      return row ? { mime: row.mime, data: row.data } : null;
    },

    async hasTopic(id) {
      return !!get('SELECT 1 FROM guide_topics WHERE id = ?', id);
    },

    async revisions() {
      return Object.fromEntries(
        all<{ id: string; revised_at: string }>('SELECT id, revised_at FROM guide_topics').map(
          (r) => [r.id, r.revised_at],
        ),
      );
    },

    async reads(memberId) {
      return Object.fromEntries(
        all<{ topic_id: string; read_at: string }>(
          'SELECT topic_id, read_at FROM guide_reads WHERE member_id = ?',
          memberId,
        ).map((r) => [r.topic_id, r.read_at]),
      );
    },

    async setRead(memberId, topicId, readAt = new Date().toISOString()) {
      return write(() => {
        if (!get('SELECT 1 FROM guide_topics WHERE id = ?', topicId)) return null;
        run(
          `INSERT INTO guide_reads (member_id, topic_id, read_at) VALUES (?, ?, ?)
           ON CONFLICT (member_id, topic_id) DO UPDATE SET read_at = excluded.read_at`,
          memberId,
          topicId,
          readAt,
        );
        return { topicId, readAt };
      });
    },
  };
}
