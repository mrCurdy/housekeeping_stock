import type { TeamDayTask } from '@app/shared';
import { Check, Star, Undo2 } from 'lucide-react';
import { useId } from 'react';
import { Button, Card } from '@/components/ui';
import { useI18n } from '@/context/I18nContext';
import { cn } from '@/lib/cn';

/** One task of My day: title, description, minutes, points, ⭐ if special; Done, or ✓ + Undo. */
export function TaskCard({ task, onDone }: { task: TeamDayTask; onDone: (done: boolean) => void }) {
  const { t } = useI18n();
  const tx = t.myDay;
  const titleId = useId();
  const done = !!task.doneAt;
  return (
    <Card
      role="article"
      aria-labelledby={titleId}
      className={cn('flex flex-col gap-3 p-4', done && 'bg-success-soft')}
    >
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
          onClick={() => onDone(false)}
        >
          {tx.undo}
        </Button>
      ) : (
        <Button
          size="lg"
          block
          leftIcon={<Check className="h-5 w-5" />}
          onClick={() => onDone(true)}
        >
          {tx.done}
        </Button>
      )}
    </Card>
  );
}
