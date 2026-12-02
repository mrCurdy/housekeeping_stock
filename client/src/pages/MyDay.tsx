import { DEFAULT_SALUTE_TEXT, salutePalette } from '@app/shared';
import { ClipboardCheck, Paintbrush } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Salute } from '@/components/Salute';
import { PageHeader } from '@/components/layout/PageHeader';
import { Alert, Button, EmptyState, LEVEL_TONES, Spinner } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { useI18n } from '@/context/I18nContext';
import { useStock } from '@/context/StockContext';
import { cn } from '@/lib/cn';
import { formatLongDate } from '@/lib/format';
import { prefersReducedMotion } from '@/lib/motion';
import { ProgressScale } from './myday/ProgressScale';
import { myDayOrder } from './myday/order';
import { ScoreStrip } from './myday/ScoreStrip';
import { type Point, StarFlight } from './myday/StarFlight';
import { TaskCard } from './myday/TaskCard';
import { useFlip } from './myday/useFlip';
import { useMyDay } from './myday/useMyDay';

/** A ⭐ on its way from a special task's card to the month total. */
interface Flight {
  key: number;
  taskId: string;
  from: Point;
  to: Point;
}

/** Where a flight lands: the total's ⭐, or the top edge of the screen when it's scrolled away. */
const flightTarget = (el: Element | null, from: Point): Point => {
  const rect = el?.getBoundingClientRect();
  if (!rect || rect.bottom <= 0) return { x: rect ? rect.left + rect.width / 2 : from.x, y: 0 };
  return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
};

/** morning before 12, afternoon before 18, evening after. */
const partOfDay = (hour: number) => (hour < 12 ? 'morning' : hour < 18 ? 'afternoon' : 'evening');

/** How long "Level up: Silver brush!" stays. */
const LEVEL_UP_MS = 3000;

/**
 * A member's own day (phone first): greeting, the month score, today's scale and task cards with
 * Done / Undo. Only member sessions reach it (`needsMember` in NAV). The scale is sticky under the
 * top bar. A Done that crosses a level
 * shows "Level up" for a moment; the last Done of the day fires the `Salute` (not with reduced
 * motion) with the member's own text/colours set by the admin, or none when they're off.
 * Cards show open tasks first, done ones after (`myDayOrder`, display only) and slide to their new
 * place (`useFlip`); a special Done sends a ⭐ flying to the month total (`StarFlight`), which counts
 * it and pops when it lands. Undo cancels that task's flights. Reduced motion: nothing flies or slides.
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
  const list = useRef<HTMLDivElement>(null);
  const total = useRef<SVGSVGElement>(null);
  const flightKey = useRef(0);
  const [flights, setFlights] = useState<Flight[]>([]);
  const [pop, setPop] = useState(0);
  useFlip(list);

  const tick = (taskId: string, done: boolean, star?: Point) => {
    if (!done) setFlights((all) => all.filter((f) => f.taskId !== taskId));
    else if (star) {
      const flight = {
        key: ++flightKey.current,
        taskId,
        from: star,
        to: flightTarget(total.current, star),
      };
      setFlights((all) => [...all, flight]);
    }
    void setDone(taskId, done);
  };
  const land = useCallback((key: number) => {
    setFlights((all) => all.filter((f) => f.key !== key));
    setPop((n) => n + 1);
  }, []);

  useEffect(() => {
    if (!levelUp) return;
    const timer = setTimeout(endLevelUp, LEVEL_UP_MS);
    return () => clearTimeout(timer);
  }, [levelUp, endLevelUp]);

  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-4">
      {day && day.tasks.length > 0 && (
        <div className="sticky top-0 z-10 -mt-6 border-b border-border bg-bg pb-2 pt-3">
          <ProgressScale progress={day.progress} />
        </div>
      )}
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
          <ScoreStrip
            today={day.today}
            month={day.month}
            levels={day.levels}
            inFlight={flights.length}
            pop={pop}
            starRef={total}
          />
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
            <div ref={list} className="relative flex flex-col gap-3">
              {myDayOrder(day.tasks).map((task) => (
                <div key={task.id} data-flip-id={task.id}>
                  <TaskCard task={task} onDone={(done, star) => tick(task.id, done, star)} />
                </div>
              ))}
            </div>
          )}
        </>
      )}
      {flights.map((f) => (
        <StarFlight key={f.key} id={f.key} from={f.from} to={f.to} onLand={land} />
      ))}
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
