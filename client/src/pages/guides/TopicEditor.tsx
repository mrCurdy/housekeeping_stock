import {
  cleanNames,
  GUIDE_CAPTION_MAX,
  GUIDE_PHOTOS_MAX,
  GUIDE_POINT_TEXT_MAX,
  GUIDE_TITLE_MAX,
  GUIDE_TOPIC_TEXT_MAX,
  type GuidePhoto,
  type GuidePoint,
  type LocalizedNames,
  type NameLang,
} from '@app/shared';
import { Eye, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import {
  AddForm,
  Button,
  Checkbox,
  CommitInput,
  CommitTextarea,
  DragGrip,
  Modal,
  Spinner,
} from '@/components/ui';
import { useConfirm } from '@/context/ConfirmContext';
import { useGuides } from '@/context/GuidesContext';
import { useI18n } from '@/context/I18nContext';
import { useToast } from '@/context/ToastContext';
import { cn } from '@/lib/cn';
import { blobToBase64, guideImageUrl, prepareImage } from '@/lib/images';
import { useDragSort } from '@/lib/useDragSort';
import { TopicSheet } from './TopicSheet';

type Tone = 'do' | 'dont' | undefined;

interface Upload {
  key: number;
  name: string;
  status: 'uploading' | 'failed';
}

/** Moves the item at `from` to index `to`. */
function moved<T>(list: T[], from: number, to: number): T[] {
  const next = [...list];
  const [item] = next.splice(from, 1);
  if (item === undefined) return list;
  next.splice(to, 0, item);
  return next;
}

/** A checklist point id: 1–16 lowercase letters or digits (the API's rule). */
const newPointId = () => Math.random().toString(36).slice(2, 10) || '1';

/**
 * A caption or point after the text shown in `lang` was edited to `value`: that version changes,
 * the base and the other versions stay. An empty base is filled; clearing the only text there is
 * (no other versions, and it was the base that showed) clears the base too.
 */
function editVersion(
  base: string,
  versions: LocalizedNames | undefined,
  value: string,
  lang: NameLang,
) {
  const { [lang]: own, ...others } = versions ?? {};
  const clear = !value && !cleanNames(others) && (own ?? base) === base;
  return {
    base: clear ? '' : base || value,
    versions: cleanNames({ ...others, ...(value && { [lang]: value }) }),
  };
}

function editCaption(photo: GuidePhoto, value: string, lang: NameLang): GuidePhoto {
  const { captions, ...rest } = photo;
  const next = editVersion(photo.caption, captions, value, lang);
  return { ...rest, caption: next.base, ...(next.versions && { captions: next.versions }) };
}

function editPoint(point: GuidePoint, value: string, lang: NameLang): GuidePoint {
  const { texts, ...rest } = point;
  const next = editVersion(point.text, texts, value, lang);
  return { ...rest, text: next.base, ...(next.versions && { texts: next.versions }) };
}

/**
 * The admin's topic editor (a wide dialog): title, text, the photo album (upload several at once,
 * captions, ✅/❌/none, reorder, delete), the checklist and a "Preview as phone". Every field saves
 * on blur or Enter (`CommitInput`), one request each. "Small fix – don't mark as updated" sends
 * `minor` with the saves made while it is ticked, so readers keep their read mark.
 */
export function TopicEditor({ topicId, onClose }: { topicId: string; onClose: () => void }) {
  const { t, lang } = useI18n();
  const toast = useToast();
  const confirm = useConfirm();
  const { data, rawData, updateTopic, removeTopic, appendPhoto, uploadGuideImage } = useGuides();
  // Shown: the UI language's versions. Saved: built on the stored entries, every version kept.
  const topic = data.topics.find((x) => x.id === topicId);
  const stored = rawData.topics.find((x) => x.id === topicId);
  const photos = stored?.photos;
  const points = stored?.checklist ?? [];

  const [minor, setMinor] = useState(false);
  const [preview, setPreview] = useState(false);
  const [uploads, setUploads] = useState<Upload[]>([]);
  const [showChecklist, setShowChecklist] = useState(false);
  const photosRef = useRef<GuidePhoto[]>(photos ?? []);
  const nextKey = useRef(0);
  const dropRef = useRef<HTMLInputElement>(null);

  // Saves always build on the latest album, also while several uploads finish one after another
  useEffect(() => {
    if (photos) photosRef.current = photos;
  }, [photos]);

  const savePhotos = (next: GuidePhoto[]) => {
    photosRef.current = next;
    updateTopic(topicId, { photos: next, ...(minor && { minor: true }) });
  };
  const savePoints = (next: GuidePoint[]) => {
    updateTopic(topicId, { checklist: next, ...(minor && { minor: true }) });
  };
  const photoSort = useDragSort(photos?.length ?? 0, (from, to) => {
    savePhotos(moved(photosRef.current, from, to));
  });
  const pointSort = useDragSort(points.length, (from, to) => {
    savePoints(moved(points, from, to));
  });

  if (!topic) return null;

  const saveTopic = (patch: { title?: string; text?: string }) => {
    updateTopic(topicId, { ...patch, ...(minor && { minor: true }) });
  };

  const setTone = (index: number, tone: Tone) => {
    savePhotos(
      photosRef.current.map((p, i) => {
        if (i !== index) return p;
        const { tone: _old, ...rest } = p;
        return tone ? { ...rest, tone } : rest;
      }),
    );
  };
  const removePhoto = async (index: number) => {
    const photo = photosRef.current[index];
    if (!photo) return;
    if (await confirm({ title: t.guides.removePhotoTitle, confirmLabel: t.common.remove })) {
      savePhotos(photosRef.current.filter((_, i) => i !== index));
    }
  };

  /** Uploads one file after another: resize, send both sizes, then add it to the album. */
  const addFiles = async (files: File[]) => {
    for (const file of files) {
      const key = nextKey.current++;
      setUploads((list) => [...list, { key, name: file.name, status: 'uploading' }]);
      try {
        if (photosRef.current.length >= GUIDE_PHOTOS_MAX) throw new Error('limit');
        const prepared = await prepareImage(file);
        const info = await uploadGuideImage({
          full: await blobToBase64(prepared.full),
          thumb: await blobToBase64(prepared.thumb),
          w: prepared.w,
          h: prepared.h,
        });
        if (!info) throw new Error('upload');
        // Onto the album as it is now: the editor may have been closed (or reopened) meanwhile
        const photo = { imageId: info.id, caption: '', w: info.w, h: info.h };
        if (!appendPhoto(topicId, photo, minor)) throw new Error('append');
        setUploads((list) => list.filter((u) => u.key !== key));
      } catch {
        setUploads((list) => list.map((u) => (u.key === key ? { ...u, status: 'failed' } : u)));
        toast.error(t.guides.uploadFailed(file.name));
      }
    }
  };

  const onPick = (list: FileList | File[] | null) => {
    const images = Array.from(list ?? []).filter((f) => f.type.startsWith('image/'));
    if (images.length) void addFiles(images);
  };

  const remove = async () => {
    if (
      await confirm({
        title: t.guides.removeTopicTitle,
        description: t.guides.removeTopicDescription,
        confirmLabel: t.common.remove,
      })
    ) {
      removeTopic(topicId);
      onClose();
    }
  };

  const toneOptions: { value: Tone; label: string }[] = [
    { value: undefined, label: t.guides.toneNone },
    { value: 'do', label: t.guides.toneDo },
    { value: 'dont', label: t.guides.toneDont },
  ];

  return (
    <Modal
      open
      onClose={onClose}
      title={topic.title}
      size="lg"
      footer={
        <div className="flex w-full flex-wrap items-center justify-between gap-2">
          <Button variant="ghost" onClick={remove}>
            <Trash2 className="h-4 w-4" />
            {t.guides.deleteTopic}
          </Button>
          <Button variant="outline" onClick={() => setPreview(true)}>
            <Eye className="h-4 w-4" />
            {t.guides.previewPhone}
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-5">
        <Checkbox
          checked={minor}
          onChange={(e) => setMinor(e.target.checked)}
          label={t.guides.smallFix}
        />

        <label className="flex flex-col gap-1 text-sm">
          <span className="text-fg-muted">{t.guides.fieldTitle}</span>
          <CommitInput
            value={topic.title}
            maxLength={GUIDE_TITLE_MAX}
            aria-label={t.guides.fieldTitle}
            onCommit={(text) => {
              const next = text.trim();
              if (next && next !== topic.title) saveTopic({ title: next });
            }}
          />
        </label>

        <label className="flex flex-col gap-1 text-sm">
          <span className="text-fg-muted">{t.guides.fieldText}</span>
          <CommitTextarea
            value={topic.text}
            maxLength={GUIDE_TOPIC_TEXT_MAX}
            rows={4}
            aria-label={t.guides.fieldText}
            onCommit={(text) => {
              if (text !== topic.text) saveTopic({ text });
            }}
          />
        </label>

        {/* Photo album */}
        <section className="flex flex-col gap-3">
          <h3 className="font-semibold">{t.guides.photos}</h3>
          <div
            className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-border p-4 text-center text-sm text-fg-muted"
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              onPick(Array.from(e.dataTransfer.files));
            }}
          >
            <p>{t.guides.dropPhotos}</p>
            <Button variant="outline" size="sm" onClick={() => dropRef.current?.click()}>
              {t.guides.pickPhotos}
            </Button>
            <input
              ref={dropRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              multiple
              className="sr-only"
              aria-label={t.guides.addPhotos}
              onChange={(e) => {
                const picked = Array.from(e.target.files ?? []);
                e.target.value = '';
                onPick(picked);
              }}
            />
          </div>

          {uploads.length > 0 && (
            <ul className="flex flex-col gap-1 text-sm">
              {uploads.map((u) => (
                <li key={u.key} className="flex items-center gap-2">
                  {u.status === 'uploading' ? (
                    <>
                      <Spinner size="sm" />
                      <span className="text-fg-muted">
                        {u.name}: {t.guides.uploading}
                      </span>
                    </>
                  ) : (
                    <>
                      <span className="text-danger">{t.guides.uploadFailed(u.name)}</span>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setUploads((list) => list.filter((x) => x.key !== u.key))}
                      >
                        {t.guides.dismiss}
                      </Button>
                    </>
                  )}
                </li>
              ))}
            </ul>
          )}

          {photos && photos.length > 0 && (
            <ul className="flex flex-col gap-3">
              {photos.map((p, i) => (
                <li
                  key={p.imageId}
                  ref={photoSort.rowRef(i)}
                  style={photoSort.rowStyle(i)}
                  className={cn(
                    'flex gap-3 rounded-xl border border-border bg-surface p-2',
                    photoSort.dragging === i && 'shadow-lg ring-1 ring-border',
                  )}
                >
                  {photos.length > 1 && (
                    <DragGrip
                      title={t.guides.dragPhoto(i + 1)}
                      aria-label={t.guides.dragPhoto(i + 1)}
                      dragging={photoSort.dragging === i}
                      {...photoSort.handleProps(i)}
                    />
                  )}
                  <img
                    src={guideImageUrl(p.imageId, 'thumb')}
                    alt=""
                    className="h-20 w-28 shrink-0 rounded-md bg-surface-2 object-cover"
                  />
                  <div className="flex min-w-0 flex-1 flex-col gap-2">
                    <CommitInput
                      value={topic.photos[i]?.caption ?? ''}
                      maxLength={GUIDE_CAPTION_MAX}
                      placeholder={t.guides.caption}
                      aria-label={t.guides.photoCaption(i + 1)}
                      onCommit={(text) => {
                        const next = text.trim();
                        if (next === (topic.photos[i]?.caption ?? '')) return;
                        savePhotos(
                          photosRef.current.map((x, j) =>
                            j === i ? editCaption(x, next, lang) : x,
                          ),
                        );
                      }}
                    />
                    <div role="group" aria-label={t.guides.tone} className="flex flex-wrap gap-1">
                      {toneOptions.map((o) => (
                        <Button
                          key={o.label}
                          size="sm"
                          variant={p.tone === o.value ? 'primary' : 'outline'}
                          aria-pressed={p.tone === o.value}
                          onClick={() => setTone(i, o.value)}
                        >
                          {o.label}
                        </Button>
                      ))}
                    </div>
                  </div>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={t.guides.removePhoto(i + 1)}
                    title={t.guides.removePhoto(i + 1)}
                    onClick={() => void removePhoto(i)}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Checklist */}
        <section className="flex flex-col gap-3">
          <h3 className="font-semibold">{t.guides.checklist}</h3>
          {points.length === 0 && !showChecklist ? (
            <div>
              <Button variant="outline" size="sm" onClick={() => setShowChecklist(true)}>
                {t.guides.addChecklist}
              </Button>
            </div>
          ) : (
            <>
              {points.length > 0 && (
                <ul className="flex flex-col gap-2">
                  {points.map((p, i) => (
                    <li
                      key={p.id}
                      ref={pointSort.rowRef(i)}
                      style={pointSort.rowStyle(i)}
                      className={cn(
                        'flex items-center gap-1 rounded-md bg-surface',
                        pointSort.dragging === i && 'shadow-lg ring-1 ring-border',
                      )}
                    >
                      {points.length > 1 && (
                        <DragGrip
                          title={t.guides.dragPoint(i + 1)}
                          aria-label={t.guides.dragPoint(i + 1)}
                          dragging={pointSort.dragging === i}
                          {...pointSort.handleProps(i)}
                        />
                      )}
                      <CommitInput
                        value={topic.checklist?.[i]?.text ?? ''}
                        maxLength={GUIDE_POINT_TEXT_MAX}
                        aria-label={t.guides.pointText(i + 1)}
                        className="min-w-0 flex-1"
                        onCommit={(text) => {
                          const next = text.trim();
                          if (next === (topic.checklist?.[i]?.text ?? '')) return;
                          savePoints(
                            next
                              ? points.map((x, j) => (j === i ? editPoint(x, next, lang) : x))
                              : points.filter((_, j) => j !== i),
                          );
                        }}
                      />
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label={t.guides.removePoint(i + 1)}
                        title={t.guides.removePoint(i + 1)}
                        onClick={() => savePoints(points.filter((_, j) => j !== i))}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </li>
                  ))}
                </ul>
              )}
              <AddForm
                placeholder={t.guides.newPoint}
                label={t.guides.addPoint}
                onAdd={(text) => {
                  savePoints([...points, { id: newPointId(), text: text.trim() }]);
                  return true;
                }}
              />
            </>
          )}
        </section>
      </div>

      {preview && <TopicSheet topicId={topicId} preview onClose={() => setPreview(false)} />}
    </Modal>
  );
}
