// The Guides stage: photos-and-text job guides the staff read on phones (pure rules).
import { cleanNames, displayName, type LocalizedNames } from './names';
import type { Guide, GuideData, GuideMark, GuidePhoto, GuidePoint, GuideTopic } from './types';

export const GUIDE_TITLE_MAX = 100;
export const GUIDE_TOPIC_TEXT_MAX = 5000;
export const GUIDE_PHOTOS_MAX = 50;
export const GUIDE_POINTS_MAX = 50;
export const GUIDE_CAPTION_MAX = 300;
export const GUIDE_POINT_TEXT_MAX = 300;

/**
 * How a task's 📄 button looks for a topic revised at `revisedAt` (ISO) and read at `readAt`
 * (ISO; missing = never read): `unread` (outline), `read` (grey), `updated` (attention colour).
 * Equal times count as read; ISO times in the same format compare as strings.
 */
export function guideMark(revisedAt: string, readAt?: string): GuideMark {
  if (!readAt) return 'unread';
  return readAt < revisedAt ? 'updated' : 'read';
}

/**
 * Stored/backup guide data with only real content: names cleaned, photos without an `imageId`
 * dropped, empty checklist points dropped, topics of missing guides dropped and an empty
 * checklist removed. Order is kept (the server orders by `pos`).
 */
export function normalizeGuides(data: GuideData): GuideData {
  const guides: Guide[] = (data.guides ?? []).map((g) => {
    const titles = cleanNames(g.titles);
    return {
      id: g.id,
      title: g.title,
      ...(titles && { titles }),
      pos: g.pos,
    };
  });
  const guideIds = new Set(guides.map((g) => g.id));
  const topics: GuideTopic[] = (data.topics ?? []).flatMap((t) => {
    if (!guideIds.has(t.guideId)) return [];
    const photos: GuidePhoto[] = (t.photos ?? [])
      .filter((p) => !!p.imageId?.trim())
      .map((p) => {
        const captions = cleanNames(p.captions);
        return {
          imageId: p.imageId.trim(),
          caption: (p.caption ?? '').trim(),
          ...(captions && { captions }),
          w: p.w,
          h: p.h,
          ...(p.tone && { tone: p.tone }),
        };
      });
    const checklist: GuidePoint[] = (t.checklist ?? []).flatMap((p) => {
      const text = (p.text ?? '').trim();
      const texts = cleanNames(p.texts);
      if (!text && !texts) return [];
      return [{ id: p.id, text, ...(texts && { texts }) }];
    });
    const titles = cleanNames(t.titles);
    const texts = cleanNames(t.texts);
    return [
      {
        id: t.id,
        guideId: t.guideId,
        title: t.title,
        ...(titles && { titles }),
        text: t.text ?? '',
        ...(texts && { texts }),
        photos,
        ...(checklist.length > 0 && { checklist }),
        revisedAt: t.revisedAt,
        pos: t.pos,
      },
    ];
  });
  return { guides, topics };
}

/** A `title`/`titles`-like pair shown in `lang` (its version, else the base). */
const localize = <T>(
  entity: T,
  baseKey: keyof T & string,
  versionsKey: keyof T & string,
  lang: string,
): T => {
  const base = entity[baseKey] as string;
  const versions = entity[versionsKey] as LocalizedNames | undefined;
  const text = displayName({ name: base, names: versions }, lang);
  if (text === base) return entity;
  return { ...entity, [baseKey]: text } as T;
};

/**
 * The guide data as shown in `lang`: guide titles, topic titles and texts, photo captions and
 * checklist points use that language's version, falling back to the base text (`displayName`).
 * `titles` etc. are kept. Data where nothing changes is returned as it is.
 */
export function localizeGuides(data: GuideData, lang: string): GuideData {
  const guides = data.guides.map((g) => localize(g, 'title', 'titles', lang));
  const topics = data.topics.map((t) => {
    const l = localize(t, 'title', 'titles', lang);
    const lt = localize(l, 'text', 'texts', lang);
    const photos = lt.photos.map((p) => localize(p, 'caption', 'captions', lang));
    const checklist = lt.checklist?.map((p) => localize(p, 'text', 'texts', lang));
    if (
      lt === t &&
      photos.every((p, i) => p === t.photos[i]) &&
      (!checklist || checklist.every((p, i) => p === t.checklist![i]))
    )
      return t;
    return {
      ...lt,
      ...(photos.some((p, i) => p !== t.photos[i]) && { photos }),
      ...(checklist && { checklist }),
    };
  });
  if (
    guides.every((g, i) => g === data.guides[i]) &&
    topics.every((t, i) => t === data.topics[i])
  )
    return data;
  return { guides, topics };
}

/** Every image id a topic uses, once, in order (the server deletes the images not listed). */
export function topicImageIds(data: GuideData): string[] {
  const seen = new Set<string>();
  const ids: string[] = [];
  for (const t of data.topics) {
    for (const p of t.photos ?? []) {
      if (p.imageId && !seen.has(p.imageId)) {
        seen.add(p.imageId);
        ids.push(p.imageId);
      }
    }
  }
  return ids;
}
