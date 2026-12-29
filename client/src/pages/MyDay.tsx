import { DEFAULT_SALUTE_TEXT, type MyDayTask, salutePalette } from '@app/shared';
import { ClipboardCheck } from 'lucide-react';
import { useCallback, useRef, useState } from 'react';
import { Salute } from '@/components/Salute';
import { PageHeader } from '@/components/layout/PageHeader';
import { Alert, Button, Card, EmptyState, Spinner } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { useI18n } from '@/context/I18nContext';
import { useStock } from '@/context/StockContext';
import { formatLongDate } from '@/lib/format';
import { groupStatus } from '@/lib/taskGroups';
import { prefersReducedMotion } from '@/lib/motion';
import { LevelFlight } from './myday/LevelFlight';
import { ProgressScale } from './myday/ProgressScale';
import { RoomNotesDialog } from './myday/RoomNotesDialog';
import { myDayGroups } from './myday/order';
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
/** Morning 5–11, afternoon 12–17, evening 18–4 (no "good morning" in the middle of the night). */
const partOfDay = (hour: number) =>
  hour >= 5 && hour < 12 ? 'morning' : hour >= 12 && hour < 18 ? 'afternoon' : 'evening';

/**
 * A member's own day (phone first): greeting, the month score, today's scale and task cards with
 * Done / Undo. Only member sessions reach it (`needsMember` in NAV). The scale is sticky under the
 * top bar. A Done that crosses a level sends the new level's badge flying from the tapped button into
 * the strip's badge (`LevelFlight`, nothing covered or blocked), which then switches and pulses (reduced
 * motion: it switches at once with a static highlight); an `aria-live` line says "Level up: …". The last Done of the day fires the `Salute` (not with reduced
 * motion) with the member's own text/colours set by the admin, or none when they're off.
 * Identical copies show as one card ("1/12 done"; Done ticks the next open copy, Undo the last done
 * one). Cards show open tasks first, done ones after (`myDayGroups`, display only) and slide to their new
 * place (`useFlip`); a special Done sends a ⭐ flying to the month total (`StarFlight`), which counts
 * it and pops when it lands. Undo cancels that task's flights. Reduced motion: nothing flies or slides.
 * Done on a General cleaning card opens its room's notes window (`RoomNotesDialog`).
 */
export default function MyDay() {
  const { t, locale } = useI18n();
  const tx = t.myDay;
  const { member } = useAuth();
  const {
    day,
    loading,
    loadError,
    reload,
    setDone,
    addNote,
    levelUp,
    endLevelUp,
    celebrate,
    endCelebrate,
  } = useMyDay();
  /** The General cleaning task just done: its notes window is open. */
  const [notesFor, setNotesFor] = useState<MyDayTask>();
  const { data } = useStock();
  const name = member?.name ?? day?.member.name ?? '';
  const salute = day?.member.salute;
  const list = useRef<HTMLDivElement>(null);
  const total = useRef<SVGSVGElement>(null);
  const flightKey = useRef(0);
  const [flights, setFlights] = useState<Flight[]>([]);
  const [pop, setPop] = useState(0);
  const badge = useRef<HTMLSpanElement>(null);
  const [pulse, setPulse] = useState(0);
  /** Where the last Done was tapped and where the strip's badge was then: a level flight's path. */
  const [levelPath, setLevelPath] = useState<{ from: Point; to: Point }>();
  const reduced = prefersReducedMotion();
  useFlip(list);

  const tick = (taskId: string, done: boolean, star?: Point, tap?: Point) => {
    if (done && tap) setLevelPath({ from: tap, to: flightTarget(badge.current, tap) });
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
    return setDone(taskId, done);
  };
  const land = useCallback((key: number) => {
    setFlights((all) => all.filter((f) => f.key !== key));
    setPop((n) => n + 1);
  }, []);

  const levelLanded = useCallback(() => {
    endLevelUp();
    setPulse((n) => n + 1);
  }, [endLevelUp]);

  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-4">
      {day && day.tasks.length > 0 && (
        // Stuck flush under the top bar (`-top-2` takes the padding back): no gap for the list to show in,
        // and `stuck-corners` covers the ones the card's rounding leaves
        <div data-no-fade className="stuck-corners sticky -top-2 z-10 -mt-6 pt-2">
          <Card className="px-4 py-3">
            <ProgressScale progress={day.progress} />
          </Card>
        </div>
      )}
      <PageHeader
        kicker={tx.greeting[partOfDay(new Date().getHours())]}
        title={name}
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
            pulse={pulse}
            badgeRef={badge}
            level={levelUp && !reduced && levelPath ? levelUp.from : day.today.level}
            highlight={!!levelUp && reduced}
          />
          {day.tasks.length === 0 ? (
            <EmptyState icon={<ClipboardCheck />} title={tx.empty} />
          ) : (
            <div ref={list} className="relative flex flex-col gap-3">
              {myDayGroups(day.tasks).map((copies) => {
                const first = copies[0]!;
                const status = groupStatus(copies);
                return (
                  <div key={first.id} data-flip-id={first.id}>
                    <TaskCard
                      task={first}
                      copies={copies}
                      onDone={(done, star, tap) => {
                        const target = done ? status.nextOpen : status.lastDone;
                        if (!target) return;
                        const saved = tick(target.id, done, star, tap);
                        const mine = target as MyDayTask;
                        if (done && mine.kind === 'cleaning' && mine.room) {
                          setNotesFor(mine);
                          // A refused Done: no window may go on saying the room is cleaned
                          void saved.then((ok) => {
                            if (!ok) setNotesFor((cur) => (cur?.id === mine.id ? undefined : cur));
                          });
                        }
                      }}
                    />
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}
      {flights.map((f) => (
        <StarFlight key={f.key} id={f.key} from={f.from} to={f.to} onLand={land} />
      ))}
      {levelUp && (reduced || levelPath) && (
        <LevelFlight
          key={`${levelUp.from}-${levelUp.to}`}
          level={levelUp.to}
          from={levelPath?.from ?? { x: 0, y: 0 }}
          to={levelPath?.to ?? { x: 0, y: 0 }}
          reduced={reduced}
          onLand={levelLanded}
        />
      )}
      {notesFor?.room && (
        <RoomNotesDialog
          number={notesFor.room.number}
          notes={notesFor.room.notes}
          save={(text) => addNote(notesFor.id, text)}
          onClose={() => setNotesFor(undefined)}
        />
      )}
      <p aria-live="polite" className="sr-only">
        {levelUp ? tx.levelUpTo(tx.levels[levelUp.to]) : ''}
      </p>
      {celebrate && !salute?.off && !reduced && (
        <Salute
          text={salute?.text || data.settings.saluteText || DEFAULT_SALUTE_TEXT}
          colors={salutePalette(salute?.colors)}
          onDone={endCelebrate}
        />
      )}
    </div>
  );
}
