import { guideMark, type GuideMark } from '@app/shared';
import { BookOpen, ChevronLeft, ChevronRight } from 'lucide-react';
import { Link, useParams } from 'react-router';
import { PageHeader } from '@/components/layout/PageHeader';
import { Alert, Badge, buttonVariants, Card, EmptyState, Spinner } from '@/components/ui';
import { useGuides } from '@/context/GuidesContext';
import { useI18n } from '@/context/I18nContext';

const MARK_TONE: Record<GuideMark, 'neutral' | 'warning' | 'primary'> = {
  read: 'neutral',
  updated: 'warning',
  unread: 'primary',
};

/**
 * The job guides (`/guides`): the list of guides; `/guides/:guideId` lists that guide's topics,
 * each with its read mark. A topic opens the topic sheet (`?topic=<id>`, see `TopicSheetHost`).
 * Phone first: one column of large rows. Reads the guides on first open (`useGuides`).
 */
export default function Guides() {
  const { guideId } = useParams();
  const { t } = useI18n();
  const { data, loaded, loading, loadError, reads } = useGuides();
  const tx = t.guides;

  const markOf = (topic: { id: string; revisedAt: string }) =>
    guideMark(topic.revisedAt, reads[topic.id]);
  const guides = [...data.guides].sort((a, b) => a.pos - b.pos);

  if (guideId !== undefined) {
    const guide = data.guides.find((g) => g.id === guideId);
    const topics = data.topics.filter((x) => x.guideId === guideId);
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
        {guide && topics.length === 0 && (
          <Card>
            <EmptyState icon={<BookOpen />} title={tx.noTopics} />
          </Card>
        )}
        {topics.length > 0 && (
          <ul className="flex flex-col gap-2">
            {topics.map((topic) => {
              const mark = markOf(topic);
              return (
                <li key={topic.id}>
                  <Link
                    to={`?topic=${encodeURIComponent(topic.id)}`}
                    className="flex min-h-14 items-center gap-3 rounded-xl border border-border bg-surface px-4 py-3 transition-colors hover:bg-surface-2"
                  >
                    <span className="min-w-0 flex-1 break-words font-medium text-fg">
                      {topic.title}
                    </span>
                    <Badge tone={MARK_TONE[mark]} outline>
                      {mark === 'read' ? tx.read : mark === 'updated' ? tx.updated : tx.unread}
                    </Badge>
                    <ChevronRight className="h-4 w-4 shrink-0 text-fg-muted" />
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    );
  }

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
          {guides.map((guide) => {
            const marks = data.topics
              .filter((x) => x.guideId === guide.id)
              .map((x) => markOf(x));
            const worst: GuideMark = marks.includes('updated')
              ? 'updated'
              : marks.includes('unread')
                ? 'unread'
                : 'read';
            return (
              <li key={guide.id}>
                <Link
                  to={`/guides/${encodeURIComponent(guide.id)}`}
                  className="flex min-h-14 items-center gap-3 rounded-xl border border-border bg-surface px-4 py-3 transition-colors hover:bg-surface-2"
                >
                  <BookOpen className="h-5 w-5 shrink-0 text-fg-muted" />
                  <span className="min-w-0 flex-1 break-words font-medium text-fg">
                    {guide.title}
                  </span>
                  {marks.length > 0 && (
                    <Badge tone={MARK_TONE[worst]} outline>
                      {worst === 'read' ? tx.read : worst === 'updated' ? tx.updated : tx.unread}
                    </Badge>
                  )}
                  <ChevronRight className="h-4 w-4 shrink-0 text-fg-muted" />
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
