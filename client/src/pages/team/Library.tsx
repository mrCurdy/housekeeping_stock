import type { TaskTemplate } from '@app/shared';
import { Broom, Library as LibraryIcon, Pencil, Plus, Search, SearchX, X } from 'lucide-react';
import { useState, type DragEvent } from 'react';
import { Button, Card, CardBody, CardHeader, CardTitle, EmptyState, Input } from '@/components/ui';
import { useConfirm } from '@/context/ConfirmContext';
import { useSelectedDate } from '@/context/DateContext';
import { useI18n } from '@/context/I18nContext';
import { useStock } from '@/context/StockContext';
import { cn } from '@/lib/cn';
import { ROOM_COLOR_CLASSES } from '@/lib/roomColors';
import { matchesText } from '@/lib/search';
import { useUntranslated } from '@/lib/untranslated';
import { LastDone } from './LastDone';
import { TASK_DRAG } from './TaskCard';
import { TemplateDialog } from './TemplateDialog';
import { useDropTarget } from './useDropTarget';

/** The drag data type of a library card; its value is the template id (the day pool takes it). */
export const TEMPLATE_DRAG = 'application/x-team-template';

const carries = (e: DragEvent) => e.dataTransfer.types.includes(TEMPLATE_DRAG);

/**
 * The Plan tab's left column: a search (title + description, case- and accent-insensitive, ×
 * clears), then every matching library task in order (title, minutes, points, ⭐ when special, one
 * muted line of description), "New task", "+" (one copy to the selected day at once), ✎ edit (dialog; delete lives in
 * the dialog, #074). The built-in General cleaning task (🧹, `kind: 'cleaning'`) has no delete. Cards are HTML5-draggable: dropping one on another card reorders the library (not
 * while searching); dropping it on the board copies it into the day. The list scrolls on its own.
 * A day task dropped anywhere on this card leaves the day (#075): only its open copies; several ask
 * to confirm like ⋮ "Remove all"; a done task stays.
 */
export function Library() {
  const { t } = useI18n();
  const untranslated = useUntranslated();
  const tx = t.team.library;
  const { data, moveTemplate, addDayTasks, removeDayTask } = useStock();
  const { date } = useSelectedDate();
  const confirm = useConfirm();
  const templates = data.team?.templates ?? [];
  const [dialog, setDialog] = useState<{ template?: TaskTemplate }>();
  const [over, setOver] = useState<number>();
  const [query, setQuery] = useState('');
  const searching = query.trim() !== '';
  const shown = templates.filter((x) => matchesText(query, x.title, x.description));
  const addButton = (tpl: TaskTemplate) => (
    <Button
      variant="outline"
      size="icon-sm"
      className="shrink-0"
      onClick={() => void addDayTasks(date, tpl.id, 1)}
      aria-label={t.team.plan.addToDay(tpl.title)}
      title={t.team.plan.addToDay(tpl.title)}
    >
      <Plus className="h-4 w-4" />
    </Button>
  );

  const drop = (e: DragEvent, to: number) => {
    setOver(undefined);
    if (!carries(e) || searching) return;
    e.preventDefault();
    const from = templates.findIndex((x) => x.id === e.dataTransfer.getData(TEMPLATE_DRAG));
    if (from >= 0 && from !== to) moveTemplate(from, to);
  };

  /** A day task dropped here: remove its open copies from the day (confirm when several). */
  const removeDrop = async (e: DragEvent) => {
    const ids = e.dataTransfer.getData(TASK_DRAG).split(',').filter(Boolean);
    const day = data.team?.days[date] ?? [];
    const open = ids
      .map((id) => day.find((x) => x.id === id))
      .filter((x): x is NonNullable<typeof x> => !!x && !x.doneAt);
    if (!open.length) return;
    if (open.length > 1) {
      const ok = await confirm({
        title: t.team.plan.removeAllTitle(open.length, open[0]!.title),
        confirmLabel: t.team.plan.removeAll,
      });
      if (!ok) return;
    }
    open.forEach((x) => removeDayTask(date, x.id));
  };
  const taskDrop = useDropTarget([TASK_DRAG], (e) => void removeDrop(e));

  return (
    <Card
      data-turn="still"
      {...taskDrop.props}
      className={cn('flex min-h-0 min-w-0 flex-col', taskDrop.over && 'ring-2 ring-danger')}
    >
      <CardHeader className="gap-3">
        <div className="flex items-center justify-between gap-2">
          <CardTitle>{t.team.plan.library}</CardTitle>
          <Button size="sm" leftIcon={<Plus className="h-4 w-4" />} onClick={() => setDialog({})}>
            {tx.add}
          </Button>
        </div>
        {templates.length > 0 && (
          <div className="relative">
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => e.key === 'Escape' && query && setQuery('')}
              placeholder={tx.search}
              aria-label={tx.search}
              leftIcon={<Search />}
              maxLength={100}
              autoComplete="off"
              className={query ? 'pr-9' : undefined}
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                title={tx.searchClear}
                aria-label={tx.searchClear}
                className="focus-ring absolute inset-y-0 right-1.5 my-auto flex h-7 w-7 cursor-pointer items-center justify-center rounded text-fg-muted hover:bg-surface-2 hover:text-fg"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        )}
      </CardHeader>
      <CardBody className="min-h-0 flex-1 overflow-y-auto">
        {templates.length === 0 ? (
          <EmptyState icon={<LibraryIcon />} title={t.team.plan.libraryEmpty} />
        ) : shown.length === 0 ? (
          <EmptyState icon={<SearchX />} title={tx.noMatch} />
        ) : (
          <ul aria-label={t.team.plan.library} className="flex flex-col gap-2">
            {shown.map((tpl, i) => (
              <li
                key={tpl.id}
                draggable
                title={tx.drag}
                onDragStart={(e) => {
                  e.dataTransfer.setData(TEMPLATE_DRAG, tpl.id);
                  e.dataTransfer.effectAllowed = 'copyMove';
                }}
                onDragOver={(e) => {
                  if (!carries(e) || searching) return;
                  e.preventDefault();
                  setOver(i);
                }}
                onDragLeave={() => setOver((o) => (o === i ? undefined : o))}
                onDragEnd={() => setOver(undefined)}
                onDrop={(e) => drop(e, i)}
                className={cn(
                  'cursor-grab rounded-md border border-border bg-surface p-3',
                  tpl.color && [
                    'border-l-4',
                    ROOM_COLOR_CLASSES[tpl.color].stripe,
                    ROOM_COLOR_CLASSES[tpl.color].soft,
                  ],
                  over === i && 'ring-2 ring-primary',
                )}
              >
                <div className="flex items-start justify-between gap-2">
                  <h4 className="flex min-w-0 flex-1 items-center gap-1.5 font-medium">
                    {tpl.kind === 'cleaning' && (
                      <Broom aria-hidden className="h-4 w-4 shrink-0 text-fg-muted" />
                    )}
                    <span
                      title={untranslated({ nameMissing: tpl.titleMissing }).title}
                      className={cn(
                        'line-clamp-2 min-w-0',
                        untranslated({ nameMissing: tpl.titleMissing }).className,
                      )}
                    >
                      {tpl.special ? `${tpl.title} ⭐` : tpl.title}
                    </span>
                  </h4>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    className="shrink-0"
                    onClick={() => setDialog({ template: tpl })}
                    aria-label={tx.edit(tpl.title)}
                    title={tx.edit(tpl.title)}
                  >
                    <Pencil className="h-4 w-4" />
                  </Button>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 flex-wrap items-center gap-x-3 text-sm text-fg-muted">
                    <span>{tx.min(tpl.minutes)}</span>
                    <span>{tx.pts(tpl.points)}</span>
                    <LastDone templateId={tpl.id} />
                  </div>
                  {!tpl.description && addButton(tpl)}
                </div>
                {tpl.description && (
                  <div className="flex items-center justify-between gap-2">
                    <p className="min-w-0 flex-1 truncate text-sm text-fg-muted">
                      {tpl.description}
                    </p>
                    {addButton(tpl)}
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </CardBody>
      {dialog && <TemplateDialog template={dialog.template} onClose={() => setDialog(undefined)} />}
    </Card>
  );
}
