import { ClipboardCheck } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Alert, Button, EmptyState, Spinner } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { useI18n } from '@/context/I18nContext';
import { formatLongDate } from '@/lib/format';
import { ProgressScale } from './myday/ProgressScale';
import { ScoreStrip } from './myday/ScoreStrip';
import { TaskCard } from './myday/TaskCard';
import { useMyDay } from './myday/useMyDay';

/** morning before 12, afternoon before 18, evening after. */
const partOfDay = (hour: number) => (hour < 12 ? 'morning' : hour < 18 ? 'afternoon' : 'evening');

/**
 * A member's own day (phone first): greeting, the month score, today's scale and task cards with
 * Done / Undo. Only member sessions reach it (`needsMember` in NAV).
 */
export default function MyDay() {
  const { t, locale } = useI18n();
  const tx = t.myDay;
  const { member } = useAuth();
  const { day, loading, loadError, reload, setDone } = useMyDay();
  const name = member?.name ?? day?.member.name ?? '';

  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-4">
      <PageHeader
        title={tx.greeting[partOfDay(new Date().getHours())](name)}
        description={day && formatLongDate(day.date, locale)}
      />
      {loadError && !day ? (
        <Alert tone="danger" title={t.common.loadFailed}>
          {loadError}{' '}
          <Button variant="link" onClick={() => void reload()}>
            {t.common.tryAgain}
          </Button>
        </Alert>
      ) : loading || !day ? (
        <div className="flex justify-center py-12 text-fg-muted">
          <Spinner />
        </div>
      ) : (
        <>
          <ScoreStrip month={day.month} />
          {day.tasks.length === 0 ? (
            <EmptyState icon={<ClipboardCheck />} title={tx.empty} />
          ) : (
            <>
              <ProgressScale progress={day.progress} />
              <div className="flex flex-col gap-3">
                {day.tasks.map((task) => (
                  <TaskCard
                    key={task.id}
                    task={task}
                    onDone={(done) => void setDone(task.id, done)}
                  />
                ))}
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}
