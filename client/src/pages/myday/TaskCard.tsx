import type { TeamDayTask } from '@app/shared';
import { Check, Star, Undo2 } from 'lucide-react';
import { useEffect, useId, useState } from 'react';
import { Button, Card } from '@/components/ui';
import { useI18n } from '@/context/I18nContext';
import { cn } from '@/lib/cn';
import { prefersReducedMotion } from '@/lib/motion';

/** How long the "+35" float and the star burst stay mounted (a bit longer than their animation). */
const FLOAT_MS = 1300;
const BURST_ANGLES = [0, 45, 90, 135, 180, 225, 270, 315];

/**
 * One task of My day: title, description, minutes, points, ⭐ if special; Done, or ✓ + Undo. A Done
 * floats "+points" (and ⭐) up from the card, a special one also bursts stars (not with reduced
 * motion; Undo never floats).
 */
export function TaskCard({ task, onDone }: { task: TeamDayTask; onDone: (done: boolean) => void }) {
  const { t } = useI18n();
  const tx = t.myDay;
  const titleId = useId();
  const done = !!task.doneAt;
  const [cheer, setCheer] = useState(0);

  useEffect(() => {
    if (!cheer) return;
    const timer = setTimeout(() => setCheer(0), FLOAT_MS);
    return () => clearTimeout(timer);
  }, [cheer]);

  const tick = (value: boolean) => {
    setCheer(value && !prefersReducedMotion() ? Date.now() : 0);
    onDone(value);
  };

  return (
    <Card
      role="article"
      aria-labelledby={titleId}
      className={cn(
        'relative flex flex-col gap-3 p-4 transition-colors',
        done && 'bg-success-soft',
      )}
    >
      {cheer > 0 && (
        <span
          key={cheer}
          aria-hidden
          className="pointer-events-none absolute right-4 top-2 z-10 text-lg font-bold text-primary animate-float-up"
        >
          {task.special ? `+${task.points} ⭐` : `+${task.points}`}
        </span>
      )}
      {cheer > 0 && task.special && (
        <span
          key={`burst-${cheer}`}
          data-star-burst
          aria-hidden
          className="pointer-events-none absolute right-6 top-6 z-10"
        >
          {BURST_ANGLES.map((angle) => (
            <Star
              key={angle}
              className="absolute h-4 w-4 fill-warning text-warning animate-star-burst"
              style={{ ['--burst-angle' as string]: `${angle}deg` }}
            />
          ))}
        </span>
      )}
      <div className="flex items-start gap-2">
        {done && <Check className="mt-0.5 h-5 w-5 shrink-0 text-success" aria-hidden />}
        <h2 id={titleId} className="min-w-0 flex-1 break-words text-base font-semibold">
          {task.title}
        </h2>
        {task.special && (
          <Star
            role="img"
            aria-label={tx.special}
            className="h-5 w-5 shrink-0 fill-warning text-warning"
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
