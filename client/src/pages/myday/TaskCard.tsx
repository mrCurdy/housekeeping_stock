import { cleaningLevel, cleanThresholds, formatDate, type MyDayTask } from '@app/shared';
import { Check, Star, Undo2 } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Button, Card } from '@/components/ui';
import { useI18n } from '@/context/I18nContext';
import { useStock } from '@/context/StockContext';
import { cn } from '@/lib/cn';
import { groupStatus } from '@/lib/taskGroups';
import { prefersReducedMotion } from '@/lib/motion';
import { taskTitle } from '@/lib/taskTitle';
import { DaysSince } from '../cleaning/DaysSince';
import { cleaningText } from '../rooms/roomText';
import { BURST_MS, FLOAT_MS } from './motionTiming';
import type { Point } from './StarFlight';

const BURST_ANGLES = [0, 45, 90, 135, 180, 225, 270, 315];

/**
 * One task of My day: title, description, minutes, points, ⭐ if special; Done, or ✓ + Undo. A Done
 * floats "+points" (and ⭐) up from the card, a special one also bursts stars (not with reduced
 * motion; Undo never floats). They play in a fixed layer on `body` where the card was at the tap,
 * so the card can slide away underneath (`useFlip`) without hiding them. A special Done also passes the centre of the card's ⭐ to `onDone`,
 * where the page starts its star flight (not with reduced motion), and every Done passes the centre of
 * the tapped button (`tap`), where a level-up badge starts its flight.
 * With several identical `copies` (`task` = the first) it is one card: "35 min each", "1/12 done"
 * with a segmented bar, Done for the next open copy and Undo for the last done one (the page picks
 * the ids); it counts as done only when every copy is. A General cleaning card shows "Room 305" (big)
 * with the broom days-since badge (from `room.lastCleaned`); without a room Done is disabled with the reason.
 */
export function TaskCard({
  task,
  copies = [task],
  onDone,
}: {
  task: MyDayTask;
  copies?: MyDayTask[];
  onDone: (done: boolean, star?: Point, tap?: Point) => void;
}) {
  const { t } = useI18n();
  const tx = t.myDay;
  const titleId = useId();
  const status = groupStatus(copies);
  const many = copies.length > 1;
  const done = status.allDone;
  const { data } = useStock();
  const title = taskTitle(task, t.team.cleaningTask.title);
  const cleaning = task.kind === 'cleaning';
  const room = cleaning ? task.room : undefined;
  /** Why Done is blocked on a General cleaning card without a (still existing) room. */
  const blocked =
    cleaning && !room && !done
      ? task.roomId
        ? t.team.cleaningTask.removed
        : t.team.cleaningTask.notChosen
      : undefined;
  const since =
    room &&
    cleaningLevel(room.lastCleaned?.date, formatDate(new Date()), cleanThresholds(data.settings));
  /** The Done moment and where the card was then (the effects stay there while it slides). */
  const [cheer, setCheer] = useState<{ at: number; rect: DOMRect }>();
  const cardRef = useRef<HTMLDivElement>(null);
  const starRef = useRef<SVGSVGElement>(null);

  useEffect(() => {
    if (!cheer) return;
    const timer = setTimeout(() => setCheer(undefined), FLOAT_MS + 100);
    return () => clearTimeout(timer);
  }, [cheer]);

  const tick = (value: boolean, button?: Element) => {
    const motion = value && !prefersReducedMotion();
    const card = cardRef.current;
    setCheer(motion && card ? { at: Date.now(), rect: card.getBoundingClientRect() } : undefined);
    const rect = motion && task.special ? starRef.current?.getBoundingClientRect() : undefined;
    const tap = button?.getBoundingClientRect();
    onDone(
      value,
      rect && { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 },
      tap && { x: tap.left + tap.width / 2, y: tap.top + tap.height / 2 },
    );
  };

  return (
    <Card
      ref={cardRef}
      role="article"
      aria-labelledby={titleId}
      className={cn(
        'relative flex flex-col gap-3 p-4 transition-colors',
        done && 'bg-success-soft',
      )}
    >
      {cheer &&
        createPortal(
          <div
            key={cheer.at}
            data-cheer-layer
            aria-hidden
            className="pointer-events-none fixed z-40"
            style={{
              left: cheer.rect.left,
              top: cheer.rect.top,
              width: cheer.rect.width,
              height: cheer.rect.height,
            }}
          >
            <span
              className="absolute right-4 top-0 whitespace-nowrap text-3xl font-extrabold text-primary drop-shadow-md animate-float-up"
              style={{ animationDuration: `${FLOAT_MS}ms` }}
            >
              {task.special ? `+${task.points} ⭐` : `+${task.points}`}
            </span>
            {task.special && (
              <span data-star-burst className="absolute right-6 top-6">
                {BURST_ANGLES.map((angle) => (
                  <Star
                    key={angle}
                    className="absolute h-4 w-4 fill-warning text-warning animate-star-burst"
                    style={{
                      ['--burst-angle' as string]: `${angle}deg`,
                      animationDuration: `${BURST_MS}ms`,
                    }}
                  />
                ))}
              </span>
            )}
          </div>,
          document.body,
        )}
      <div className="flex items-start gap-2">
        {done && <Check className="mt-0.5 h-5 w-5 shrink-0 text-success" aria-hidden />}
        <h2 id={titleId} className="min-w-0 flex-1 break-words text-base font-semibold">
          {title}
        </h2>
        {task.special && (
          <Star
            ref={starRef}
            role="img"
            aria-label={tx.special}
            className="h-7 w-7 shrink-0 fill-warning text-warning"
          />
        )}
      </div>
      {room && since && (
        <div className="flex items-center gap-3">
          <span className="text-2xl font-bold">{t.team.cleaningTask.room(room.number)}</span>
          <DaysSince
            days={since.days}
            color={since.color}
            label={cleaningText(since.days, room.lastCleaned?.by ?? '', t.rooms)}
            className="text-base"
          />
        </div>
      )}
      {blocked && <p className="text-sm font-medium text-warning">{blocked}</p>}
      {task.description && (
        <p className="whitespace-pre-line break-words text-sm text-fg-muted">{task.description}</p>
      )}
      <div className="flex items-center gap-3 text-sm text-fg-muted">
        <span>{many ? tx.each(tx.minutes(task.minutes)) : tx.minutes(task.minutes)}</span>
        <span>·</span>
        <span>{many ? tx.each(tx.points(task.points)) : tx.points(task.points)}</span>
      </div>
      {many && (
        <div className="flex flex-col gap-1.5">
          <p className="flex items-center gap-1 text-sm font-medium">
            <span>{tx.groupDone(status.done, status.total)}</span>
            {done && <Check className="h-4 w-4 text-success" aria-hidden />}
          </p>
          <div aria-hidden data-segments className="flex gap-0.5">
            {copies.map((x) => (
              <span
                key={x.id}
                className={cn(
                  'h-2 flex-1 rounded-full transition-colors',
                  x.doneAt ? 'bg-success' : 'bg-surface-2',
                )}
              />
            ))}
          </div>
        </div>
      )}
      {many && !done && status.done > 0 ? (
        <div className="flex gap-2">
          <Button
            variant="outline"
            size="lg"
            leftIcon={<Undo2 className="h-4 w-4" />}
            onClick={() => tick(false)}
          >
            {tx.undo}
          </Button>
          <Button
            size="lg"
            className="flex-1"
            leftIcon={<Check className="h-5 w-5" />}
            onClick={(e) => tick(true, e.currentTarget)}
          >
            {tx.done}
          </Button>
        </div>
      ) : done ? (
        <Button
          variant="outline"
          size="lg"
          block
          leftIcon={<Undo2 className="h-4 w-4" />}
          onClick={() => tick(false)}
        >
          {tx.undo}
        </Button>
      ) : (
        <Button
          size="lg"
          block
          leftIcon={<Check className="h-5 w-5" />}
          onClick={(e) => tick(true, e.currentTarget)}
          disabled={!!blocked}
          title={blocked}
        >
          {tx.done}
        </Button>
      )}
    </Card>
  );
}
