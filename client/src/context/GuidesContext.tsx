import {
  cleanNames,
  GUIDE_PHOTOS_MAX,
  localizeGuides,
  type Guide,
  type GuideData,
  type GuideImageCreateInput,
  type GuidePhoto,
  type GuideTopic,
  type LocalizedNames,
  type NameLang,
  type TopicPatchInput,
} from '@app/shared';
import {
  createContext,
  use,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { api, apiErrorMessage } from '@/lib/api';
import { useAuth } from './AuthContext';
import { useI18n } from './I18nContext';
import { useToast } from './ToastContext';

/** A member's read marks (or this device's for a shared session): `{ [topicId]: ISO readAt }`. */
export type GuideReads = Record<string, string>;

/** Shared (PIN/QR) sessions keep their read marks in this localStorage key. */
export const GUIDE_READS_KEY = 'fomka.guideReads';

export interface GuideImageInfo {
  id: string;
  w: number;
  h: number;
}

/** Guide edits (optimistic: the screen changes at once, one request; a failure toasts and reloads). */
export interface GuideMutations {
  addGuide(title: string): Promise<Guide | undefined>;
  renameGuide(id: string, title: string): void;
  removeGuide(id: string): void;
  moveGuide(from: number, to: number): void;
  addTopic(guideId: string, title: string, text?: string): Promise<GuideTopic | undefined>;
  updateTopic(id: string, patch: TopicPatchInput): void;
  removeTopic(id: string): void;
  /** Adds a photo to the album as it is now; false when it is full or the topic is gone. */
  appendPhoto(id: string, photo: GuidePhoto, minor?: boolean): boolean;
  moveTopic(guideId: string, from: number, to: number): void;
  /** Uploads an already resized photo (`lib/images.ts` `prepareImage`). */
  uploadGuideImage(input: GuideImageCreateInput): Promise<GuideImageInfo | undefined>;
}

export interface GuidesApi extends GuideMutations {
  /** Guides and topics with the current UI language's versions shown (`localizeGuides`). */
  data: GuideData;
  /** Guides and topics as stored, every language version included. */
  rawData: GuideData;
  loading: boolean;
  /** True once a load has succeeded (before that the data is empty, not 'no guides'). */
  loaded: boolean;
  /** Set when the last load failed. */
  loadError: string | null;
  reload(): Promise<void>;
  /** Fetches once, the first time a guide page or the topic sheet opens (`useGuides` calls it). */
  ensureLoaded(): void;
  reads: GuideReads;
  /** Marks a topic read now (server for members, this device's localStorage otherwise). */
  markRead(topicId: string): void;
}

const GuidesContext = createContext<GuidesApi | null>(null);

const emptyData = (): GuideData => ({ guides: [], topics: [] });

function readLocalReads(): GuideReads {
  try {
    const raw = localStorage.getItem(GUIDE_READS_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return {};
    return Object.fromEntries(
      Object.entries(parsed).filter(([, value]) => typeof value === 'string'),
    );
  } catch {
    return {};
  }
}

function writeLocalReads(reads: GuideReads) {
  try {
    localStorage.setItem(GUIDE_READS_KEY, JSON.stringify(reads));
  } catch {
    /* storage unavailable */
  }
}

/** `entity` with `title` changed in `lang` (only that version) or, without `lang`, the base. */
function withTitle<T extends { title: string; titles?: LocalizedNames }>(
  entity: T,
  title: string,
  lang?: NameLang,
): T {
  const { titles, ...rest } = entity;
  const versions = cleanNames(lang ? { ...titles, [lang]: title } : titles);
  return {
    ...rest,
    title: lang ? entity.title : title,
    ...(versions && { titles: versions }),
  } as T;
}

/** As `withTitle` for `text`; an empty base is filled too (as the server does). */
function withText<T extends { text: string; texts?: LocalizedNames }>(
  entity: T,
  text: string,
  lang?: NameLang,
): T {
  const { texts, ...rest } = entity;
  const versions = cleanNames(lang ? { ...texts, [lang]: text } : texts);
  const base = lang && entity.text ? entity.text : text;
  return { ...rest, text: base, ...(versions && { texts: versions }) } as T;
}

/** A topic with `patch` applied as the server would (`lang`, `minor` / `revisedAt`). */
function patchedTopic(topic: GuideTopic, patch: TopicPatchInput): GuideTopic {
  let next = topic;
  if (patch.title !== undefined) next = withTitle(next, patch.title, patch.lang);
  if (patch.text !== undefined) next = withText(next, patch.text, patch.lang);
  if (patch.photos !== undefined) next = { ...next, photos: patch.photos.map((p) => ({ ...p })) };
  if (patch.checklist !== undefined) {
    const { checklist: _old, ...rest } = next;
    const checklist = patch.checklist.map((p) => ({ ...p }));
    next = { ...rest, ...(checklist.length > 0 && { checklist }) };
  }
  const changed =
    patch.title !== undefined ||
    patch.text !== undefined ||
    patch.photos !== undefined ||
    patch.checklist !== undefined;
  if (changed && !patch.minor) next = { ...next, revisedAt: new Date().toISOString() };
  return next;
}

function movedList<T>(list: readonly T[], from: number, to: number): T[] | null {
  if (from < 0 || to < 0 || from >= list.length || to >= list.length) return null;
  const next = [...list];
  const [row] = next.splice(from, 1);
  if (row === undefined) return null;
  next.splice(to, 0, row);
  return next;
}

/**
 * Guides data on the client. Not part of `StockData` (no 15 s poll): `GET /guides` and the read
 * marks load the first time a guide page or the topic sheet opens. Edits are optimistic and fall
 * back to a reload with a toast when a request fails, like `StockContext`. Members keep read
 * marks on the server (`/me/guide-reads`); shared PIN/QR sessions keep them in `localStorage`.
 */
export function GuidesProvider({ children }: { children: ReactNode }) {
  const { member } = useAuth();
  const { t, lang } = useI18n();
  const toast = useToast();
  const [raw, setRaw] = useState<GuideData>(emptyData);
  /** The latest `raw`, also for callbacks made before the last change (a running upload). */
  const rawRef = useRef(raw);
  const [loading, setLoading] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reads, setReads] = useState<GuideReads>(() => (member ? {} : readLocalReads()));
  const readsRef = useRef(reads);
  const pending = useRef(0);
  const version = useRef(0);
  const readsVersion = useRef(0);
  const loadingRef = useRef(false);
  const loadedRef = useRef(false);

  const setReadsNow = useCallback((next: GuideReads) => {
    readsRef.current = next;
    readsVersion.current++;
    setReads(next);
  }, []);

  const reload = useCallback(() => {
    loadingRef.current = true;
    setLoading(true);
    const startedAt = version.current;
    const readsAt = readsVersion.current;
    const guides = api.get<GuideData>('/guides');
    const marks = member ? api.get<GuideReads>('/me/guide-reads') : Promise.resolve(null);
    return Promise.all([guides, marks]).then(
      ([fresh, freshReads]) => {
        if (pending.current === 0 && version.current === startedAt) {
          rawRef.current = fresh;
          setRaw(fresh);
        }
        if (freshReads && readsVersion.current === readsAt) {
          readsRef.current = freshReads;
          readsVersion.current++;
          setReads(freshReads);
        }
        loadedRef.current = true;
        setLoaded(true);
        setLoadError(null);
        setLoading(false);
        loadingRef.current = false;
      },
      (err: unknown) => {
        setLoadError(apiErrorMessage(err, t));
        setLoading(false);
        loadingRef.current = false;
      },
    );
  }, [member, t]);

  const ensureLoaded = useCallback(() => {
    if (loadedRef.current || loadingRef.current) return;
    void reload();
  }, [reload]);

  const edit = useCallback((fn: (data: GuideData) => void) => {
    const next = structuredClone(rawRef.current);
    fn(next);
    rawRef.current = next;
    setRaw(next);
  }, []);

  const send = useCallback(
    async <T,>(
      request: () => Promise<T>,
      { rethrow = false }: { rethrow?: boolean } = {},
    ): Promise<T | undefined> => {
      let failed = false;
      version.current++;
      pending.current++;
      try {
        return await request();
      } catch (err) {
        if (rethrow) throw err;
        toast.error(t.common.notSaved, apiErrorMessage(err, t));
        failed = true;
        return undefined;
      } finally {
        pending.current--;
        if (failed) void reload();
      }
    },
    [reload, toast, t],
  );

  const markRead = useCallback(
    (topicId: string) => {
      const at = new Date().toISOString();
      const next = { ...readsRef.current, [topicId]: at };
      setReadsNow(next);
      if (!member) {
        writeLocalReads(next);
        return;
      }
      void send(async () => {
        const res = await api.put<{ topicId: string; readAt: string }>(
          `/me/guide-reads/${encodeURIComponent(topicId)}`,
          {},
        );
        const updated = { ...readsRef.current, [res.topicId]: res.readAt };
        setReadsNow(updated);
      });
    },
    [member, send, setReadsNow],
  );

  const updateTopic = useCallback(
    (id: string, patch: TopicPatchInput) => {
      const body: TopicPatchInput = { ...patch, lang: patch.lang ?? lang };
      edit((d) => {
        const i = d.topics.findIndex((topic) => topic.id === id);
        if (i >= 0) d.topics[i] = patchedTopic(d.topics[i]!, body);
      });
      void send(() => api.patch(`/guide-topics/${encodeURIComponent(id)}`, body));
    },
    [edit, lang, send],
  );

  const mutations = useMemo<GuideMutations>(
    () => ({
      async addGuide(title) {
        const res = await send(() => api.post<Guide>('/guides', { title, lang }));
        if (res) edit((d) => void d.guides.push(res));
        return res;
      },
      renameGuide(id, title) {
        edit((d) => {
          const i = d.guides.findIndex((g) => g.id === id);
          if (i >= 0) d.guides[i] = withTitle(d.guides[i]!, title, lang);
        });
        void send(() => api.patch(`/guides/${encodeURIComponent(id)}`, { title, lang }));
      },
      removeGuide(id) {
        edit((d) => {
          d.guides = d.guides.filter((g) => g.id !== id);
          d.topics = d.topics.filter((topic) => topic.guideId !== id);
        });
        void send(() => api.delete(`/guides/${encodeURIComponent(id)}`));
      },
      moveGuide(from, to) {
        const ids = movedList(
          raw.guides.map((g) => g.id),
          from,
          to,
        );
        if (!ids) return;
        edit((d) => {
          const next = movedList(d.guides, from, to);
          if (!next) return;
          d.guides = next;
          d.guides.forEach((g, i) => {
            g.pos = i;
          });
        });
        void send(() => api.put('/guides/order', { ids }));
      },
      async addTopic(guideId, title, text = '') {
        const res = await send(() =>
          api.post<GuideTopic>(`/guides/${encodeURIComponent(guideId)}/topics`, {
            title,
            text,
            lang,
          }),
        );
        if (res) edit((d) => void d.topics.push(res));
        return res;
      },
      updateTopic,
      appendPhoto(id, photo, minor) {
        const topic = rawRef.current.topics.find((x) => x.id === id);
        if (!topic || topic.photos.length >= GUIDE_PHOTOS_MAX) return false;
        updateTopic(id, { photos: [...topic.photos, photo], ...(minor && { minor }) });
        return true;
      },
      removeTopic(id) {
        edit((d) => {
          d.topics = d.topics.filter((topic) => topic.id !== id);
        });
        void send(() => api.delete(`/guide-topics/${encodeURIComponent(id)}`));
      },
      moveTopic(guideId, from, to) {
        const own = raw.topics.filter((topic) => topic.guideId === guideId);
        const ids = movedList(
          own.map((topic) => topic.id),
          from,
          to,
        );
        if (!ids) return;
        edit((d) => {
          const list = d.topics.filter((topic) => topic.guideId === guideId);
          const next = movedList(list, from, to);
          if (!next) return;
          next.forEach((topic, i) => {
            topic.pos = i;
          });
          let k = 0;
          d.topics = d.topics.map((topic) => (topic.guideId === guideId ? next[k++]! : topic));
        });
        void send(() => api.put(`/guides/${encodeURIComponent(guideId)}/topics/order`, { ids }));
      },
      uploadGuideImage(input) {
        return send(() => api.post<GuideImageInfo>('/guide-images', input));
      },
    }),
    [edit, lang, raw, send, updateTopic],
  );

  const data = localizeGuides(raw, lang);

  const value = useMemo<GuidesApi>(
    () => ({
      data,
      rawData: raw,
      loading,
      loaded,
      loadError,
      reload,
      ensureLoaded,
      reads,
      markRead,
      ...mutations,
    }),
    [data, raw, loading, loaded, loadError, reload, ensureLoaded, reads, markRead, mutations],
  );

  return <GuidesContext value={value}>{children}</GuidesContext>;
}

/** Guides data; loads it lazily the first time a guide page or the topic sheet uses it. */
export function useGuides(): GuidesApi {
  const ctx = use(GuidesContext);
  if (!ctx) throw new Error('useGuides must be used inside <GuidesProvider>');
  const { ensureLoaded } = ctx;
  useEffect(() => {
    ensureLoaded();
  }, [ensureLoaded]);
  return ctx;
}

/** Read marks for the reader UI: server for members, localStorage for shared sessions. */
export function useGuideReads() {
  const ctx = use(GuidesContext);
  if (!ctx) throw new Error('useGuideReads must be used inside <GuidesProvider>');
  const { ensureLoaded } = ctx;
  useEffect(() => {
    ensureLoaded();
  }, [ensureLoaded]);
  return useMemo(() => ({ reads: ctx.reads, markRead: ctx.markRead }), [ctx.reads, ctx.markRead]);
}
