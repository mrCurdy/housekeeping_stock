import { DEFAULT_SALUTE_TEXT, salutePalette } from '@app/shared';
import { ClipboardCheck, Paintbrush, Palette } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Salute } from '@/components/Salute';
import { PageHeader } from '@/components/layout/PageHeader';
import { Alert, Button, EmptyState, LEVEL_TONES, Spinner } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { useI18n } from '@/context/I18nContext';
import { useStock } from '@/context/StockContext';
import { cn } from '@/lib/cn';
import { formatLongDate } from '@/lib/format';
import { prefersReducedMotion } from '@/lib/motion';
import { LookSheet } from './myday/LookSheet';
import { ProgressScale } from './myday/ProgressScale';
import { ScoreStrip } from './myday/ScoreStrip';
import { TaskCard } from './myday/TaskCard';
import { useMyDay } from './myday/useMyDay';

/** morning before 12, afternoon before 18, evening after. */
const partOfDay = (hour: number) => (hour < 12 ? 'morning' : hour < 18 ? 'afternoon' : 'evening');

/** How long "Level up: Silver brush!" stays. */
const LEVEL_UP_MS = 3000;

/**
 * A member's own day (phone first): greeting, the month score, today's scale and task cards with
 * Done / Undo. Only member sessions reach it (`needsMember` in NAV). A Done that crosses a level
 * shows "Level up" for a moment; the last Done of the day fires the `Salute` (not with reduced
 * motion) with the member's own text/colours set by the admin, or none when they're off. "My
 * colours" (next to the greeting) opens `LookSheet`, the member's own app palette and theme.
 */
export default function MyDay() {
  const { t, locale } = useI18n();
  const tx = t.myDay;
  const { member } = useAuth();
  const { day, loading, loadError, reload, setDone, levelUp, endLevelUp, celebrate, endCelebrate } =
    useMyDay();
  const { data } = useStock();
  const name = member?.name ?? day?.member.name ?? '';
  const salute = day?.member.salute;
  const [lookOpen, setLookOpen] = useState(false);

  useEffect(() => {
    if (!levelUp) return;
    const timer = setTimeout(endLevelUp, LEVEL_UP_MS);
    return () => clearTimeout(timer);
  }, [levelUp, endLevelUp]);

  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-4">
      <PageHeader
        title={tx.greeting[partOfDay(new Date().getHours())](name)}
        description={day && formatLongDate(day.date, locale)}
        actions={
          <Button
            variant="outline"
            size="sm"
            leftIcon={<Palette className="h-4 w-4 text-primary" aria-hidden />}
            onClick={() => setLookOpen(true)}
          >
            {tx.look.open}
          </Button>
        }
      />
      <LookSheet open={lookOpen} onClose={() => setLookOpen(false)} />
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
          <ScoreStrip month={day.month} levels={day.levels} />
          {levelUp && (
            <p
              role="status"
              className={cn(
                'flex items-center justify-center gap-2 rounded-lg border px-4 py-2 font-semibold motion-safe:animate-pop-in',
                LEVEL_TONES[levelUp],
              )}
            >
              <Paintbrush className="h-5 w-5" aria-hidden />
              {tx.levelUp(tx.levels[levelUp])}
            </p>
          )}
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
      {celebrate && !salute?.off && !prefersReducedMotion() && (
        <Salute
          text={salute?.text || data.settings.saluteText || DEFAULT_SALUTE_TEXT}
          colors={salutePalette(salute?.colors)}
          onDone={endCelebrate}
        />
      )}
    </div>
  );
}
