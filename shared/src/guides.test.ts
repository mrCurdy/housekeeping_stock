import { describe, expect, it } from 'vitest';
import {
  GUIDE_PHOTOS_MAX,
  GUIDE_POINTS_MAX,
  guideMark,
  localizeGuides,
  normalizeGuides,
  topicImageIds,
} from './guides';
import { backupSchema, guideCreateSchema, templatePatchSchema, topicPatchSchema } from './schemas';
import type { GuideData } from './types';

describe('guideMark', () => {
  const revised = '2026-05-02T10:00:00.000Z';

  it('is unread when the topic was never read', () => {
    expect(guideMark(revised)).toBe('unread');
  });

  it('is read when read at or after the last revision', () => {
    expect(guideMark(revised, '2026-05-02T10:00:01.000Z')).toBe('read');
    expect(guideMark(revised, '2026-05-09T08:00:00.000Z')).toBe('read');
  });

  it('is read on equal times', () => {
    expect(guideMark(revised, revised)).toBe('read');
  });

  it('is updated when the topic changed after it was read', () => {
    expect(guideMark(revised, '2026-05-01T23:59:59.000Z')).toBe('updated');
  });
});

describe('normalizeGuides', () => {
  const data: GuideData = {
    guides: [
      { id: 'g2', title: 'Second', pos: 2 },
      { id: 'g1', title: 'First', titles: { et: '  Esimene  ', ru: '   ' }, pos: 1 },
    ],
    topics: [
      {
        id: 't2',
        guideId: 'g1',
        title: 'Two',
        text: '',
        photos: [
          { imageId: 'b', caption: ' B ', w: 800, h: 600 },
          { imageId: ' ', caption: 'no id', w: 1, h: 1 },
        ],
        revisedAt: '2026-01-01T00:00:00.000Z',
        pos: 2,
      },
      {
        id: 't1',
        guideId: 'g1',
        title: 'One',
        text: 'Hi',
        photos: [],
        checklist: [
          { id: 'p1', text: '   ' },
          { id: 'p2', text: ' Do it ' },
          { id: 'p3', text: '', texts: { et: 'Tee' } },
        ],
        revisedAt: '2026-01-01T00:00:00.000Z',
        pos: 1,
      },
      {
        id: 't3',
        guideId: 'gone',
        title: 'Orphan',
        text: '',
        photos: [],
        revisedAt: '2026-01-01T00:00:00.000Z',
        pos: 3,
      },
      {
        id: 't4',
        guideId: 'g2',
        title: 'Empty checklist',
        text: '',
        photos: [],
        checklist: [],
        revisedAt: '2026-01-01T00:00:00.000Z',
        pos: 1,
      },
    ],
  };

  it('keeps the given order and cleans names and captions', () => {
    const n = normalizeGuides(data);
    expect(n.guides.map((g) => g.id)).toEqual(['g2', 'g1']);
    expect(n.guides[1]!.titles).toEqual({ et: 'Esimene' });
    expect(n.guides[0]!.titles).toBeUndefined();
    expect(n.topics.map((t) => t.id)).toEqual(['t2', 't1', 't4']);
  });

  it('drops photos without an image id, empty points and topics of missing guides', () => {
    const n = normalizeGuides(data);
    expect(n.topics.some((t) => t.id === 't3')).toBe(false);
    const two = n.topics.find((t) => t.id === 't2')!;
    expect(two.photos).toEqual([{ imageId: 'b', caption: 'B', w: 800, h: 600 }]);
    const one = n.topics.find((t) => t.id === 't1')!;
    expect(one.checklist!.map((p) => p.id)).toEqual(['p2', 'p3']);
    expect(one.checklist![0]!.text).toBe('Do it');
  });

  it('stores no empty checklist', () => {
    const n = normalizeGuides(data);
    expect('checklist' in n.topics.find((t) => t.id === 't4')!).toBe(false);
  });

  it('keeps a topic whose only photo is fine and no text', () => {
    const n = normalizeGuides({
      guides: [{ id: 'g', title: 'G', pos: 1 }],
      topics: [
        { id: 't', guideId: 'g', title: 'T', text: '', photos: [], revisedAt: 'x', pos: 1 },
      ],
    });
    expect(n.topics).toHaveLength(1);
  });
});

describe('localizeGuides', () => {
  const data = normalizeGuides({
    guides: [{ id: 'g', title: 'Guide', titles: { et: 'Juhend' }, pos: 1 }],
    topics: [
      {
        id: 't',
        guideId: 'g',
        title: 'Topic',
        titles: { ru: 'Тема' },
        text: 'Text',
        texts: { et: 'Tekst' },
        photos: [{ imageId: 'i', caption: 'Cap', captions: { et: 'Pealkiri' }, w: 10, h: 10 }],
        checklist: [{ id: 'p', text: 'Point', texts: { et: 'Punkt' } }],
        revisedAt: '2026-01-01T00:00:00.000Z',
        pos: 1,
      },
    ],
  });

  it('shows the language version and falls back to the base text', () => {
    const et = localizeGuides(data, 'et');
    expect(et.guides[0]!.title).toBe('Juhend');
    expect(et.topics[0]!.title).toBe('Topic');
    expect(et.topics[0]!.text).toBe('Tekst');
    expect(et.topics[0]!.photos[0]!.caption).toBe('Pealkiri');
    expect(et.topics[0]!.checklist![0]!.text).toBe('Punkt');
  });

  it('keeps the per-language versions and the unchanged data as it is', () => {
    expect(localizeGuides(data, 'et').topics[0]!.titles).toEqual({ ru: 'Тема' });
    expect(localizeGuides(data, 'en')).toBe(data);
  });
});

describe('topicImageIds', () => {
  it('lists every used image once, in order', () => {
    const data: GuideData = {
      guides: [{ id: 'g', title: 'G', pos: 1 }],
      topics: [
        {
          id: 'a',
          guideId: 'g',
          title: 'A',
          text: '',
          photos: [
            { imageId: 'one', caption: '', w: 1, h: 1 },
            { imageId: 'two', caption: '', w: 1, h: 1 },
          ],
          revisedAt: 'x',
          pos: 1,
        },
        {
          id: 'b',
          guideId: 'g',
          title: 'B',
          text: '',
          photos: [{ imageId: 'two', caption: '', w: 1, h: 1 }],
          revisedAt: 'x',
          pos: 2,
        },
      ],
    };
    expect(topicImageIds(data)).toEqual(['one', 'two']);
    expect(topicImageIds({ guides: [], topics: [] })).toEqual([]);
  });
});

describe('guide schemas', () => {
  it('reads guide and topic bodies', () => {
    expect(guideCreateSchema.parse({ title: ' Cleaning ', lang: 'et' })).toEqual({
      title: 'Cleaning',
      lang: 'et',
    });
    const patch = topicPatchSchema.parse({
      title: 'Beds',
      lang: 'ru',
      minor: true,
      photos: [{ imageId: 'i1', w: 2560, h: 1440, tone: 'do' }],
      checklist: [{ id: 'p1', text: 'Tuck the sheet', texts: { et: 'Pane lina' } }],
    });
    expect(patch.photos![0]).toEqual({
      imageId: 'i1',
      caption: '',
      w: 2560,
      h: 1440,
      tone: 'do',
    });
    expect(patch.checklist![0]!.texts).toEqual({ et: 'Pane lina' });
  });

  it('caps photos, points and point text', () => {
    const photo = { imageId: 'i', w: 10, h: 10 };
    const tooManyPhotos = Array.from({ length: GUIDE_PHOTOS_MAX + 1 }, () => photo);
    expect(topicPatchSchema.safeParse({ photos: tooManyPhotos }).success).toBe(false);
    expect(
      topicPatchSchema.safeParse({ photos: tooManyPhotos.slice(1) }).success,
    ).toBe(true);
    const point = { id: 'p', text: 'x' };
    const tooManyPoints = Array.from({ length: GUIDE_POINTS_MAX + 1 }, () => point);
    expect(topicPatchSchema.safeParse({ checklist: tooManyPoints }).success).toBe(false);
    expect(
      topicPatchSchema.safeParse({ checklist: [{ id: 'p', text: 'x'.repeat(301) }] }).success,
    ).toBe(false);
  });

  it('template patches take a guide topic or null', () => {
    expect(templatePatchSchema.parse({ guideTopicId: 'topic-1' }).guideTopicId).toBe('topic-1');
    expect(templatePatchSchema.parse({ guideTopicId: null }).guideTopicId).toBeNull();
    expect(templatePatchSchema.safeParse({ guideTopicId: '' }).success).toBe(false);
  });
});

describe('guides in a backup', () => {
  it('reads guide text and keeps the template link', () => {
    const parsed = backupSchema.parse({
      items: [],
      guides: {
        guides: [{ id: 'g', title: 'G', pos: 1 }],
        topics: [
          {
            id: 't',
            guideId: 'g',
            title: 'T',
            text: 'Text',
            photos: [{ imageId: 'i', caption: 'Cap', w: 10, h: 10 }],
            checklist: [{ id: 'p', text: 'Point' }],
            revisedAt: '2026-01-01T00:00:00.000Z',
            pos: 1,
          },
        ],
      },
      team: {
        members: [],
        templates: [
          { id: 'tpl', title: 'Beds', description: '', minutes: 10, points: 10, guideTopicId: 't' },
        ],
        days: {},
        schedule: {},
      },
    });
    expect(parsed.guides!.topics[0]!.photos).toHaveLength(1);
    expect(parsed.guides!.topics[0]!.checklist![0]!.text).toBe('Point');
    expect(parsed.team!.templates.find((t) => t.id === 'tpl')!.guideTopicId).toBe('t');
  });

  it('leaves guides out of old backups', () => {
    expect(backupSchema.parse({ items: [] }).guides).toBeUndefined();
  });
});
