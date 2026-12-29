import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { backupSchema, emptyStockData, type GuideData } from '@app/shared';
import type { Db } from '../src/db';
import { createSqliteDb } from '../src/db/sqlite/index';

const TODAY = '2026-12-02';

describe('Guides storage', () => {
  let dir: string;
  let clock = TODAY;
  const opened: Db[] = [];
  const open = async (opts: { importFrom?: string; backupDays?: number } = {}) => {
    const db = createSqliteDb(join(dir, 'stock.db'), {
      backupDays: 0,
      today: () => clock,
      ...opts,
    });
    await db.init();
    opened.push(db);
    return db;
  };

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'stock-guides-'));
    clock = TODAY;
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-02T10:00:00.000Z'));
  });
  afterEach(async () => {
    vi.useRealTimers();
    for (const db of opened.splice(0)) await db.close();
    rmSync(dir, { recursive: true, force: true });
  });

  it('guides: create, patch (localized), order, delete', async () => {
    const db = await open();
    expect(await db.guides.list()).toEqual({ guides: [], topics: [] });

    const g1 = await db.guides.createGuide({ title: 'Cleaning', lang: 'en' });
    expect(g1).toEqual({
      id: expect.any(String),
      title: 'Cleaning',
      titles: { en: 'Cleaning' },
      pos: 0,
    });
    const g2 = await db.guides.createGuide({ title: 'Kitchen' });
    expect(g2).toEqual({ id: expect.any(String), title: 'Kitchen', pos: 1 });

    expect(await db.guides.patchGuide(g1.id, { title: 'Siivous', lang: 'et' })).toEqual({
      ...g1,
      titles: { en: 'Cleaning', et: 'Siivous' },
    });
    expect(await db.guides.patchGuide(g1.id, { title: 'Housekeeping' })).toEqual({
      ...g1,
      title: 'Housekeeping',
      titles: { en: 'Cleaning', et: 'Siivous' },
    });
    expect(await db.guides.patchGuide(g1.id, {})).toMatchObject({ title: 'Housekeeping' });
    expect(await db.guides.patchGuide('nope', { title: 'X' })).toBeNull();

    const ordered = await db.guides.orderGuides([g2.id, g1.id]);
    expect(ordered.map((g) => g.id)).toEqual([g2.id, g1.id]);
    expect(ordered.map((g) => g.pos)).toEqual([0, 1]);
    expect((await db.guides.list()).guides.map((g) => g.id)).toEqual([g2.id, g1.id]);

    expect(await db.guides.deleteGuide('nope')).toBe(false);
    expect(await db.guides.deleteGuide(g1.id)).toBe(true);
    expect(await db.guides.deleteGuide(g1.id)).toBe(false);
    expect((await db.guides.list()).guides.map((g) => g.id)).toEqual([g2.id]);
  });

  it('topics: create, patch (languages, revisedAt vs minor), order, delete', async () => {
    const db = await open();
    const g1 = await db.guides.createGuide({ title: 'Cleaning' });
    const g2 = await db.guides.createGuide({ title: 'Kitchen' });

    const t1 = (await db.guides.createTopic(g1.id, {
      title: 'Beds',
      text: 'Make them',
      lang: 'en',
    }))!;
    expect(t1).toEqual({
      id: expect.any(String),
      guideId: g1.id,
      title: 'Beds',
      titles: { en: 'Beds' },
      text: 'Make them',
      texts: { en: 'Make them' },
      photos: [],
      revisedAt: '2026-12-02T10:00:00.000Z',
      pos: 0,
    });
    expect(await db.guides.createTopic('nope', { title: 'X', text: '' })).toBeNull();
    const t2 = (await db.guides.createTopic(g1.id, { title: 'Bath', text: '' }))!;
    expect(t2).not.toHaveProperty('titles');
    expect(t2).not.toHaveProperty('checklist');
    const t3 = (await db.guides.createTopic(g2.id, { title: 'Fridge', text: '' }))!;
    expect((await db.guides.list()).topics.map((t) => t.id)).toEqual([t1.id, t2.id, t3.id]);

    // a minor save changes the content but keeps revisedAt
    vi.setSystemTime(new Date('2026-12-02T10:30:00.000Z'));
    let p = (await db.guides.patchTopic(t1.id, { text: 'Small fix', minor: true }))!;
    expect(p.text).toBe('Small fix');
    expect(p.revisedAt).toBe('2026-12-02T10:00:00.000Z');

    // a normal save sets revisedAt; with lang only that language's version changes
    vi.setSystemTime(new Date('2026-12-02T11:00:00.000Z'));
    p = (await db.guides.patchTopic(t1.id, { title: 'Sängyt', text: 'Pane ne', lang: 'et' }))!;
    expect(p.title).toBe('Beds');
    expect(p.titles).toEqual({ en: 'Beds', et: 'Sängyt' });
    expect(p.text).toBe('Small fix');
    expect(p.texts).toEqual({ en: 'Make them', et: 'Pane ne' });
    expect(p.revisedAt).toBe('2026-12-02T11:00:00.000Z');

    // photos and checklist; an empty checklist is removed
    p = (await db.guides.patchTopic(t1.id, {
      photos: [{ imageId: 'img-a', caption: 'Folded', w: 100, h: 80, tone: 'do' }],
      checklist: [{ id: 'c1', text: 'Check corners', texts: { en: 'Check corners' } }],
    }))!;
    expect(p.photos).toEqual([{ imageId: 'img-a', caption: 'Folded', w: 100, h: 80, tone: 'do' }]);
    expect(p.checklist).toEqual([
      { id: 'c1', text: 'Check corners', texts: { en: 'Check corners' } },
    ]);
    p = (await db.guides.patchTopic(t1.id, { checklist: [] }))!;
    expect(p).not.toHaveProperty('checklist');
    p = (await db.guides.patchTopic(t1.id, { photos: [] }))!;
    expect(p.photos).toEqual([]);
    expect(await db.guides.patchTopic('nope', { text: 'x' })).toBeNull();

    // topic order is per guide; the other guide's topics are untouched
    expect(await db.guides.orderTopics('nope', [t2.id])).toBeNull();
    const ordered = (await db.guides.orderTopics(g1.id, [t2.id, t1.id]))!;
    expect(ordered.map((t) => t.id)).toEqual([t2.id, t1.id]);
    expect(ordered.map((t) => t.pos)).toEqual([0, 1]);
    expect((await db.guides.list()).topics.map((t) => t.id)).toEqual([t2.id, t1.id, t3.id]);
    expect((await db.guides.list()).topics.find((t) => t.id === t3.id)!.pos).toBe(0);

    expect(await db.guides.deleteTopic('nope')).toBe(false);
    expect(await db.guides.deleteTopic(t2.id)).toBe(true);
    expect(await db.guides.deleteTopic(t2.id)).toBe(false);
    expect((await db.guides.list()).topics.map((t) => t.id)).toEqual([t1.id, t3.id]);
  });

  it('images: add/get full and thumb, unused images removed with topic changes and deletes', async () => {
    const db = await open();
    const img = (data: number[], thumb: number[]) =>
      db.guides.addImage({
        mime: 'image/jpeg',
        w: 100,
        h: 80,
        data: new Uint8Array(data),
        thumb: new Uint8Array(thumb),
      });
    const photo = (imageId: string) => ({ imageId, caption: '', w: 100, h: 80 });

    const img1 = await img([1, 2, 3], [9]);
    expect(img1).toEqual({ id: expect.any(String), w: 100, h: 80 });
    const full = await db.guides.getImage(img1.id);
    expect(full?.mime).toBe('image/jpeg');
    expect([...full!.data]).toEqual([1, 2, 3]);
    const thumb = await db.guides.getImage(img1.id, 'thumb');
    expect([...thumb!.data]).toEqual([9]);
    expect(await db.guides.getImage('nope')).toBeNull();

    const g = await db.guides.createGuide({ title: 'G' });
    const t = (await db.guides.createTopic(g.id, { title: 'T', text: '' }))!;
    const img2 = await img([4], [5]);
    await db.guides.patchTopic(t.id, { photos: [photo(img1.id), photo(img2.id)] });

    // dropping an image from the album removes it at once; a fresh upload survives (#177),
    // an old one never used is removed
    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() - 2 * 60 * 60 * 1000 });
    const stale = await img([13], [14]);
    vi.useRealTimers();
    const img3 = await img([6], [7]);
    expect(await db.guides.getImage(img3.id)).not.toBeNull();
    await db.guides.patchTopic(t.id, { photos: [photo(img1.id)] });
    expect(await db.guides.getImage(img2.id)).toBeNull();
    expect(await db.guides.getImage(img3.id)).not.toBeNull();
    expect(await db.guides.getImage(stale.id)).toBeNull();
    expect(await db.guides.getImage(img1.id)).not.toBeNull();

    // deleting the topic removes its images
    const img4 = await img([8], [10]);
    await db.guides.patchTopic(t.id, { photos: [photo(img1.id), photo(img4.id)] });
    await db.guides.deleteTopic(t.id);
    expect(await db.guides.getImage(img1.id)).toBeNull();
    expect(await db.guides.getImage(img4.id)).toBeNull();

    // deleting a guide deletes its topics and their images
    const g2 = await db.guides.createGuide({ title: 'G2' });
    const t2 = (await db.guides.createTopic(g2.id, { title: 'T2', text: '' }))!;
    const img5 = await img([11], [12]);
    await db.guides.patchTopic(t2.id, { photos: [photo(img5.id)] });
    expect(await db.guides.deleteGuide(g2.id)).toBe(true);
    expect(await db.guides.getImage(img5.id)).toBeNull();
    expect((await db.guides.list()).topics).toEqual([]);
  });

  it('reads per member; removing a member drops their reads', async () => {
    const db = await open();
    const ann = await db.team.addMember('Ann');
    const mari = await db.team.addMember('Mari');
    const g = await db.guides.createGuide({ title: 'G' });
    const t = (await db.guides.createTopic(g.id, { title: 'T', text: '' }))!;

    expect(await db.guides.reads(ann.id)).toEqual({});
    expect(await db.guides.setRead(ann.id, 'nope', '2026-12-02T10:00:00.000Z')).toBeNull();
    expect(await db.guides.setRead(ann.id, t.id, '2026-12-02T10:00:00.000Z')).toEqual({
      topicId: t.id,
      readAt: '2026-12-02T10:00:00.000Z',
    });
    expect(await db.guides.reads(ann.id)).toEqual({ [t.id]: '2026-12-02T10:00:00.000Z' });
    expect(await db.guides.reads(mari.id)).toEqual({});

    vi.setSystemTime(new Date('2026-12-02T12:00:00.000Z'));
    expect(await db.guides.setRead(ann.id, t.id)).toEqual({
      topicId: t.id,
      readAt: '2026-12-02T12:00:00.000Z',
    });
    expect(await db.guides.reads(ann.id)).toEqual({ [t.id]: '2026-12-02T12:00:00.000Z' });

    expect(await db.team.removeMember(ann.id)).toBe(true);
    expect(await db.guides.reads(ann.id)).toEqual({});
    expect(await db.team.removeMember(mari.id)).toBe(true);
  });

  it('snapshot carries guide text when asked; restore keeps or replaces guides; backup has text', async () => {
    const db = await open({ backupDays: 30 });
    const g = await db.guides.createGuide({ title: 'Cleaning', lang: 'en' });
    const t = (await db.guides.createTopic(g.id, { title: 'Beds', text: 'Make them' }))!;
    await db.guides.patchTopic(t.id, {
      photos: [{ imageId: 'img-1', caption: 'Folded', w: 100, h: 80 }],
      checklist: [{ id: 'c1', text: 'Check' }],
    });
    const listed = await db.guides.list();

    expect((await db.snapshot()).guides).toBeUndefined();
    expect((await db.snapshot({ guides: true })).guides).toEqual(listed);

    // the daily backup of the day includes the guide text (never image bytes)
    clock = '2026-12-03';
    await db.items.create('Towel');
    const backup = JSON.parse(readFileSync(join(dir, 'backups', 'db-2026-12-03.json'), 'utf8')) as {
      guides?: GuideData;
    };
    expect(backup.guides).toEqual(listed);

    // a restore without `guides` (an old backup) keeps the stored guides
    await db.replace(backupSchema.parse({ items: [] }));
    expect(await db.guides.list()).toEqual(listed);

    // a restore with `guides` replaces the text
    const next: GuideData = {
      guides: [{ id: 'g-new', title: 'New', pos: 0 }],
      topics: [
        {
          id: 't-new',
          guideId: 'g-new',
          title: 'Topic',
          text: '',
          photos: [],
          revisedAt: '2026-12-02T10:00:00.000Z',
          pos: 0,
        },
      ],
    };
    await db.replace({ ...emptyStockData(), guides: next });
    expect(await db.guides.list()).toEqual(next);
  });

  it('imports guide text from db.json on the first start', async () => {
    const data = backupSchema.parse({
      items: [],
      guides: {
        guides: [{ id: 'g-1', title: 'Imported', pos: 0 }],
        topics: [
          {
            id: 't-1',
            guideId: 'g-1',
            title: 'Topic',
            text: 'Read',
            photos: [{ imageId: 'img-missing', caption: '', w: 10, h: 10 }],
            revisedAt: '2026-12-02T10:00:00.000Z',
            pos: 0,
          },
        ],
      },
    });
    writeFileSync(join(dir, 'db.json'), JSON.stringify(data));
    const db = await open({ importFrom: join(dir, 'db.json') });
    const listed = await db.guides.list();
    expect(listed.guides).toEqual([{ id: 'g-1', title: 'Imported', pos: 0 }]);
    expect(listed.topics).toMatchObject([
      {
        id: 't-1',
        guideId: 'g-1',
        title: 'Topic',
        text: 'Read',
        photos: [{ imageId: 'img-missing' }],
      },
    ]);
  });
});
