import { guideMark, type GuideMark } from '@app/shared';
import { AlertCircle, Check, ChevronLeft, Circle, X } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useSearchParams } from 'react-router';
import {
  Alert,
  Badge,
  Button,
  Card,
  CardBody,
  CardHeader,
  CardTitle,
  Spinner,
  WindowMorph,
} from '@/components/ui';
import { PhotoViewer, type PhotoViewerPhoto } from '@/components/ui/PhotoViewer';
import { useGuides } from '@/context/GuidesContext';
import { useI18n } from '@/context/I18nContext';
import { cn } from '@/lib/cn';
import { guideImageUrl } from '@/lib/images';

const MARK_TONE: Record<GuideMark, 'neutral' | 'warning' | 'primary'> = {
  read: 'neutral',
  updated: 'warning',
  unread: 'primary',
};

/**
 * Full-screen sheet for `?topic=<id>` (mounted by `TopicSheetHost` on any page, so My day keeps its
 * scroll). Top bar: big ← Back and the title. Body: the text, the photo album (numbered cards, a
 * tap opens `PhotoViewer` at that photo), then the optional checklist (read-only circles).
 * Closing it (Back, Esc, the phone's back gesture: the `topic` param goes) marks the topic read,
 * once, when the sheet unmounts. A topic that no longer exists → "This topic was removed".
 */
export function TopicSheet({
  topicId,
  preview = false,
  onClose,
}: {
  topicId: string;
  /** The editor's "Preview as phone": closing calls `onClose` and marks nothing read. */
  preview?: boolean;
  onClose?: () => void;
}) {
  const { t } = useI18n();
  const [, setSearchParams] = useSearchParams();
  const { data, loaded, loadError, reads, markRead } = useGuides();
  const sheet = useRef<HTMLDivElement>(null);
  const [viewer, setViewer] = useState<{ index: number } | null>(null);

  const topic = data.topics.find((x) => x.id === topicId);

  // The unmount cleanup below reads the latest values without re-running on every change
  const latest = useRef({ topicId, exists: false, markRead, preview });
  useEffect(() => {
    latest.current = { topicId, exists: topic !== undefined, markRead, preview };
  });
  useEffect(
    () => () => {
      const now = latest.current;
      if (now.exists && !now.preview) now.markRead(now.topicId);
    },
    [],
  );

  const close = () => {
    if (onClose) onClose();
    else setSearchParams({}, { replace: true });
  };

  useEffect(() => {
    if (viewer) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        if (onClose) onClose();
        else setSearchParams({}, { replace: true });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [viewer, onClose, setSearchParams]);

  const topBar = (title: string, right: ReactNode) => (
    <div className="flex h-16 shrink-0 items-center justify-between gap-2 border-b border-border bg-surface px-4">
      <Button
        variant="ghost"
        size="icon"
        className="h-11 w-11 shrink-0"
        onClick={close}
        aria-label={t.common.close}
      >
        <ChevronLeft className="h-6 w-6" />
      </Button>
      <h1 className="min-w-0 flex-1 break-words text-center text-base font-semibold">{title}</h1>
      <div className="flex w-11 shrink-0 justify-end">{right}</div>
    </div>
  );

  const frame = (children: ReactNode, title: string, right: ReactNode = null) => (
    <WindowMorph open target={sheet}>
      <div
        ref={sheet}
        className="fixed inset-0 z-50 flex flex-col bg-surface p-safe"
        role="dialog"
        data-no-fade
        aria-modal="true"
        aria-label={title}
      >
        {topBar(title, right)}
        {children}
      </div>
    </WindowMorph>
  );

  if (!topic) {
    if (!loaded) {
      return frame(
        <div className="flex flex-1 items-center justify-center px-4">
          {loadError ? <Alert tone="danger">{loadError}</Alert> : <Spinner />}
        </div>,
        t.guides.title,
      );
    }
    return frame(
      <div className="flex flex-1 flex-col items-center justify-center gap-2 px-4 text-center">
        <AlertCircle className="mb-2 h-12 w-12 text-warning" />
        <p className="text-lg font-medium">{t.guides.topicRemoved}</p>
        <p className="text-sm text-fg-muted">{t.guides.back}</p>
      </div>,
      t.guides.title,
    );
  }

  const mark = guideMark(topic.revisedAt, reads[topic.id]);
  const markLabel = { read: t.guides.read, updated: t.guides.updated, unread: t.guides.unread }[
    mark
  ];
  const viewerPhotos: PhotoViewerPhoto[] = topic.photos.map((p) => ({
    id: p.imageId,
    thumb: guideImageUrl(p.imageId, 'thumb'),
    full: guideImageUrl(p.imageId, 'full'),
    caption: p.caption || undefined,
  }));

  return (
    <>
      {frame(
        <div className="flex-1 overflow-y-auto p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <div className="mx-auto w-full max-w-3xl space-y-6">
            {topic.text && (
              <Card className="p-4">
                <p className="whitespace-pre-wrap break-words text-sm text-fg">{topic.text}</p>
              </Card>
            )}

            {topic.photos.length > 0 && (
              <div className="space-y-4">
                {topic.photos.map((photo, i) => (
                  <Card key={photo.imageId} className="overflow-hidden p-0">
                    <button
                      type="button"
                      className="block w-full text-left"
                      onClick={() => setViewer({ index: i })}
                    >
                      <div className="relative aspect-video w-full bg-surface-2">
                        <img
                          src={guideImageUrl(photo.imageId, 'full')}
                          alt={
                            photo.caption
                              ? `${t.guides.photoAlt(i + 1)}: ${photo.caption}`
                              : t.guides.photoAlt(i + 1)
                          }
                          className="h-full w-full object-cover"
                          loading="lazy"
                        />
                        <div className="absolute top-2 left-2 flex h-6 w-6 items-center justify-center rounded-full bg-scrim font-mono text-xs text-viewer-fg">
                          {i + 1}
                        </div>
                        {photo.tone && (
                          <div
                            className={cn(
                              'absolute top-2 right-2 flex h-6 w-6 items-center justify-center rounded-full text-viewer-fg',
                              photo.tone === 'do' ? 'bg-success' : 'bg-danger',
                            )}
                          >
                            {photo.tone === 'do' ? (
                              <Check className="h-4 w-4" />
                            ) : (
                              <X className="h-4 w-4" />
                            )}
                          </div>
                        )}
                      </div>
                      {photo.caption && (
                        <p className="border-t border-border bg-surface p-3 text-sm text-fg-muted">
                          {photo.caption}
                        </p>
                      )}
                    </button>
                  </Card>
                ))}
              </div>
            )}

            {topic.checklist && topic.checklist.length > 0 && (
              <Card>
                <CardHeader>
                  <CardTitle>{t.guides.checklist}</CardTitle>
                </CardHeader>
                <CardBody className="space-y-3">
                  {topic.checklist.map((point) => (
                    <div key={point.id} className="flex items-start gap-3">
                      <div className="mt-1 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-border bg-surface">
                        <Circle className="h-3 w-3 text-fg-muted" />
                      </div>
                      <p className="whitespace-pre-wrap break-words text-sm text-fg">
                        {point.text}
                      </p>
                    </div>
                  ))}
                </CardBody>
              </Card>
            )}
          </div>
        </div>,
        topic.title,
        <Badge tone={MARK_TONE[mark]} outline>
          {markLabel}
        </Badge>,
      )}

      {viewer && (
        <PhotoViewer
          photos={viewerPhotos}
          index={viewer.index}
          onClose={() => setViewer(null)}
          label={topic.title}
        />
      )}
    </>
  );
}
