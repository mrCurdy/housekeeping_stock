import type { TeamDayTask } from '@app/shared';
import { Check, Star, Undo2 } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Button, Card } from '@/components/ui';
import { useI18n } from '@/context/I18nContext';
import { cn } from '@/lib/cn';
import { prefersReducedMotion } from '@/lib/motion';
import { BURST_MS, FLOAT_MS } from './motionTiming';
import type { Point } from './StarFlight';

const BURST_ANGLES = [0, 45, 90, 135, 180, 225, 270, 315];

/**
 * One task of My day: title, description, minutes, points, ⭐ if special; Done, or ✓ + Undo. A Done
 * floats "+points" (and ⭐) up from the card, a special one also bursts stars (not with reduced
 * motion; Undo never floats). They play in a fixed layer on `body` where the card was at the tap,
 * so the card can slide away underneath (`useFlip`) without hiding them. A special Done also passes the centre of the card's ⭐ to `onDone`,
 * where the page starts its star flight (not with reduced motion).
 */
export function TaskCard({
  task,
  onDone,
}: {
  task: TeamDayTask;
  onDone: (done: boolean, star?: Point) => void;
}) {
  const { t } = useI18n();
  const tx = t.myDay;
  const titleId = useId();
  const done = !!task.doneAt;
  /** The Done moment and where the card was then (the effects stay there while it slides). */
  const [cheer, setCheer] = useState<{ at: number; rect: DOMRect }>();
  const cardRef = useRef<HTMLDivElement>(null);
  const starRef = useRef<SVGSVGElement>(null);

  useEffect(() => {
    if (!cheer) return;
    const timer = setTimeout(() => setCheer(undefined), FLOAT_MS + 100);
    return () => clearTimeout(timer);
  }, [cheer]);

  const tick = (value: boolean) => {
    const motion = value && !prefersReducedMotion();
    const card = cardRef.current;
    setCheer(motion && card ? { at: Date.now(), rect: card.getBoundingClientRect() } : undefined);
    const rect = motion && task.special ? starRef.current?.getBoundingClientRect() : undefined;
    onDone(value, rect && { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 });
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
          {task.title}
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
      {task.description && (
        <p className="whitespace-pre-line break-words text-sm text-fg-muted">{task.description}</p>
      )}
      <div className="flex items-center gap-3 text-sm text-fg-muted">
        <span>{tx.minutes(task.minutes)}</span>
        <span>·</span>
        <span>{tx.points(task.points)}</span>
      </div>
      {done ? (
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
        <Button size="lg" block leftIcon={<Check className="h-5 w-5" />} onClick={() => tick(true)}>
          {tx.done}
        </Button>
      )}
    </Card>
  );
}
