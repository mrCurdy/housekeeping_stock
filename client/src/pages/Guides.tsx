import { GUIDE_TITLE_MAX, guideMark, type GuideMark } from '@app/shared';
import { BookOpen, ChevronLeft, ChevronRight, Pencil, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { PageHeader } from '@/components/layout/PageHeader';
import {
  AddForm,
  Alert,
  Badge,
  Button,
  buttonVariants,
  Card,
  CommitInput,
  DragGrip,
  EmptyState,
  Spinner,
} from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { useConfirm } from '@/context/ConfirmContext';
import { useGuides } from '@/context/GuidesContext';
import { useI18n } from '@/context/I18nContext';
import { useDragSort } from '@/lib/useDragSort';
import { TopicEditor } from './guides/TopicEditor';

const MARK_TONE: Record<GuideMark, 'neutral' | 'warning' | 'primary'> = {
  read: 'neutral',
  updated: 'warning',
  unread: 'primary',
};

const ROW =
  'flex min-h-14 items-center gap-3 rounded-xl border border-border bg-surface px-4 py-3 transition-colors hover:bg-surface-2';

/**
 * The job guides. `/guides`: the list of guides. `/guides/:guideId`: that guide's topics with their
 * read marks; a topic opens the topic sheet (`?topic=<id>`, see `TopicSheetHost`). Admins
 * (`guidesEdit`) also add, rename, delete and drag guides and topics here, and edit a topic in
 * `TopicEditor`. Housekeepers and reception only read. Phone first.
 */
export default function Guides() {
  const { guideId } = useParams();
  return guideId !== undefined ? <GuideTopics guideId={guideId} /> : <GuideList />;
}

function GuideList() {
  const { t } = useI18n();
  const canEdit = useAuth().can('guidesEdit');
  const confirm = useConfirm();
  const { data, loaded, loading, loadError, reads, addGuide, renameGuide, removeGuide, moveGuide } =
    useGuides();
  const tx = t.guides;
  const guides = [...data.guides].sort((a, b) => a.pos - b.pos);
  const sort = useDragSort(guides.length, moveGuide);

  return (
    <div className="mx-auto w-full max-w-3xl">
      <PageHeader title={tx.title} />
      {loadError && <Alert tone="danger">{loadError}</Alert>}
      {!loaded && loading && <Spinner />}
      {loaded && guides.length === 0 && (
        <Card>
          <EmptyState icon={<BookOpen />} title={tx.emptyTitle} description={tx.emptyDescription} />
        </Card>
      )}
      {guides.length > 0 && (
        <ul className="flex flex-col gap-2">
          {guides.map((guide, i) => {
            const marks = data.topics
              .filter((x) => x.guideId === guide.id)
              .map((x) => guideMark(x.revisedAt, reads[x.id]));
            const worst: GuideMark = marks.includes('updated')
              ? 'updated'
              : marks.includes('unread')
                ? 'unread'
                : 'read';
            const open = (
              <Link
                to={`/guides/${encodeURIComponent(guide.id)}`}
                aria-label={canEdit ? tx.openGuide(guide.title) : undefined}
                data-morph={canEdit ? undefined : 'card'}
                className={canEdit ? buttonVariants({ variant: 'ghost', size: 'icon-sm' }) : ROW}
              >
                {!canEdit && <BookOpen className="h-5 w-5 shrink-0 text-fg-muted" />}
                {!canEdit && (
                  <span className="min-w-0 flex-1 break-words font-medium text-fg">
                    {guide.title}
                  </span>
                )}
                {!canEdit && marks.length > 0 && (
                  <Badge tone={MARK_TONE[worst]} outline>
                    {worst === 'read' ? tx.read : worst === 'updated' ? tx.updated : tx.unread}
                  </Badge>
                )}
                {!canEdit && <ChevronRight className="h-4 w-4 shrink-0 text-fg-muted" />}
                {canEdit && <ChevronRight className="h-4 w-4" />}
              </Link>
            );
            if (!canEdit) return <li key={guide.id}>{open}</li>;
            return (
              <li
                key={guide.id}
                ref={sort.rowRef(i)}
                style={sort.rowStyle(i)}
                data-morph="card"
                className="flex items-center gap-1 rounded-xl border border-border bg-surface px-2 py-2"
              >
                {guides.length > 1 && (
                  <DragGrip
                    title={tx.dragGuide(guide.title)}
                    aria-label={tx.dragGuide(guide.title)}
                    dragging={sort.dragging === i}
                    {...sort.handleProps(i)}
                  />
                )}
                <CommitInput
                  value={guide.title}
                  maxLength={GUIDE_TITLE_MAX}
                  aria-label={tx.guideName(guide.title)}
                  className="min-w-0 flex-1 font-medium"
                  onCommit={(text) => {
                    const next = text.trim();
                    if (next && next !== guide.title) renameGuide(guide.id, next);
                  }}
                />
                {open}
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={tx.removeGuide(guide.title)}
                  title={tx.removeGuide(guide.title)}
                  onClick={async () => {
                    if (
                      await confirm({
                        title: tx.removeGuideTitle,
                        description: tx.removeGuideDescription,
                        confirmLabel: t.common.remove,
                      })
                    ) {
                      removeGuide(guide.id);
                    }
                  }}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </li>
            );
          })}
        </ul>
      )}
      {canEdit && (
        <div className="mt-4">
          <AddForm
            placeholder={tx.newGuide}
            label={tx.addGuide}
            onAdd={async (name) => Boolean(await addGuide(name))}
          />
        </div>
      )}
    </div>
  );
}

function GuideTopics({ guideId }: { guideId: string }) {
  const { t } = useI18n();
  const canEdit = useAuth().can('guidesEdit');
  const confirm = useConfirm();
  const { data, loaded, loading, loadError, reads, addTopic, moveTopic, removeTopic } = useGuides();
  const [editing, setEditing] = useState<string | null>(null);
  const tx = t.guides;
  const guide = data.guides.find((g) => g.id === guideId);
  const topics = data.topics.filter((x) => x.guideId === guideId);
  const sort = useDragSort(topics.length, (from, to) => moveTopic(guideId, from, to));

  return (
    <div className="mx-auto w-full max-w-3xl">
      <PageHeader
        title={guide?.title ?? tx.title}
        actions={
          <Link
            to="/guides"
            className={buttonVariants({ variant: 'ghost', size: 'sm' })}
            aria-label={tx.back}
          >
            <ChevronLeft className="h-4 w-4" />
            {tx.back}
          </Link>
        }
      />
      {loadError && <Alert tone="danger">{loadError}</Alert>}
      {!loaded && loading && <Spinner />}
      {loaded && !guide && (
        <Card>
          <EmptyState icon={<BookOpen />} title={tx.emptyTitle} description={tx.emptyDescription} />
        </Card>
      )}
      {guide && topics.length === 0 && !canEdit && (
        <Card>
          <EmptyState icon={<BookOpen />} title={tx.noTopics} />
        </Card>
      )}
      {topics.length > 0 && (
        <ul className="flex flex-col gap-2">
          {topics.map((topic, i) => {
            const mark = guideMark(topic.revisedAt, reads[topic.id]);
            const label = mark === 'read' ? tx.read : mark === 'updated' ? tx.updated : tx.unread;
            const link = (
              <Link
                to={`?topic=${encodeURIComponent(topic.id)}`}
                className="flex min-w-0 flex-1 items-center gap-3 py-2"
              >
                <span className="min-w-0 flex-1 break-words font-medium text-fg">
                  {topic.title}
                </span>
                <Badge tone={MARK_TONE[mark]} outline>
                  {label}
                </Badge>
                {!canEdit && <ChevronRight className="h-4 w-4 shrink-0 text-fg-muted" />}
              </Link>
            );
            if (!canEdit) {
              return (
                <li key={topic.id} data-morph="card" className={ROW}>
                  {link}
                </li>
              );
            }
            return (
              <li
                key={topic.id}
                ref={sort.rowRef(i)}
                style={sort.rowStyle(i)}
                data-morph="card"
                className="flex items-center gap-1 rounded-xl border border-border bg-surface px-2 py-1"
              >
                {topics.length > 1 && (
                  <DragGrip
                    title={tx.dragTopic(topic.title)}
                    aria-label={tx.dragTopic(topic.title)}
                    dragging={sort.dragging === i}
                    {...sort.handleProps(i)}
                  />
                )}
                {link}
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={tx.editTopic(topic.title)}
                  title={tx.editTopic(topic.title)}
                  onClick={() => setEditing(topic.id)}
                >
                  <Pencil className="h-4 w-4" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={tx.removeTopic(topic.title)}
                  title={tx.removeTopic(topic.title)}
                  onClick={async () => {
                    if (
                      await confirm({
                        title: tx.removeTopicTitle,
                        description: tx.removeTopicDescription,
                        confirmLabel: t.common.remove,
                      })
                    ) {
                      removeTopic(topic.id);
                    }
                  }}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </li>
            );
          })}
        </ul>
      )}
      {canEdit && guide && (
        <div className="mt-4">
          <AddForm
            placeholder={tx.newTopic}
            label={tx.addTopic}
            onAdd={async (title) => {
              const topic = await addTopic(guideId, title);
              if (topic) setEditing(topic.id);
              return Boolean(topic);
            }}
          />
        </div>
      )}
      {canEdit && editing && (
        <TopicEditor key={editing} topicId={editing} onClose={() => setEditing(null)} />
      )}
    </div>
  );
}
