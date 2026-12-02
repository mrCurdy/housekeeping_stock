import type { TaskTemplate } from '@app/shared';
import { CalendarPlus, Library as LibraryIcon, Pencil, Plus, Trash2 } from 'lucide-react';
import { useState, type DragEvent } from 'react';
import { Button, Card, CardBody, CardHeader, CardTitle, EmptyState } from '@/components/ui';
import { useConfirm } from '@/context/ConfirmContext';
import { useSelectedDate } from '@/context/DateContext';
import { useI18n } from '@/context/I18nContext';
import { useStock } from '@/context/StockContext';
import { cn } from '@/lib/cn';
import { TemplateDialog } from './TemplateDialog';

/** The drag data type of a library card; its value is the template id (the day pool takes it). */
export const TEMPLATE_DRAG = 'application/x-team-template';

const carries = (e: DragEvent) => e.dataTransfer.types.includes(TEMPLATE_DRAG);

/**
 * The Plan tab's left column: every library task in order (title, minutes, points, ⭐ when
 * special, one muted line of description), "New task", add to the selected day, ✎ edit (dialog)
 * and delete (confirmed). Cards are HTML5-draggable: dropping one on another card reorders the
 * library; dropping it on the board copies it into the day.
 */
export function Library() {
  const { t } = useI18n();
  const tx = t.team.library;
  const { data, removeTemplate, moveTemplate, addDayTask } = useStock();
  const { date } = useSelectedDate();
  const confirm = useConfirm();
  const templates = data.team?.templates ?? [];
  const [dialog, setDialog] = useState<{ template?: TaskTemplate }>();
  const [over, setOver] = useState<number>();

  const remove = async (tpl: TaskTemplate) => {
    const ok = await confirm({
      title: tx.removeTitle(tpl.title),
      description: tx.removeText,
      confirmLabel: tx.removeConfirm,
    });
    if (ok) removeTemplate(tpl.id);
  };

  const drop = (e: DragEvent, to: number) => {
    setOver(undefined);
    if (!carries(e)) return;
    e.preventDefault();
    const from = templates.findIndex((x) => x.id === e.dataTransfer.getData(TEMPLATE_DRAG));
    if (from >= 0 && from !== to) moveTemplate(from, to);
  };

  return (
    <Card className="flex min-w-0 flex-col">
      <CardHeader className="flex-row items-center justify-between gap-2">
        <CardTitle>{t.team.plan.library}</CardTitle>
        <Button size="sm" leftIcon={<Plus className="h-4 w-4" />} onClick={() => setDialog({})}>
          {tx.add}
        </Button>
      </CardHeader>
      <CardBody>
        {templates.length === 0 ? (
          <EmptyState icon={<LibraryIcon />} title={t.team.plan.libraryEmpty} />
        ) : (
          <ul aria-label={t.team.plan.library} className="flex flex-col gap-2">
            {templates.map((tpl, i) => (
              <li
                key={tpl.id}
                draggable
                title={tx.drag}
                onDragStart={(e) => {
                  e.dataTransfer.setData(TEMPLATE_DRAG, tpl.id);
                  e.dataTransfer.effectAllowed = 'copyMove';
                }}
                onDragOver={(e) => {
                  if (!carries(e)) return;
                  e.preventDefault();
                  setOver(i);
                }}
                onDragLeave={() => setOver((o) => (o === i ? undefined : o))}
                onDragEnd={() => setOver(undefined)}
                onDrop={(e) => drop(e, i)}
                className={cn(
                  'flex cursor-grab items-start gap-2 rounded-md border border-border bg-surface p-3',
                  over === i && 'ring-2 ring-primary',
                )}
              >
                <div className="min-w-0 flex-1">
                  <h4 className="truncate font-medium">
                    {tpl.special ? `${tpl.title} ⭐` : tpl.title}
                  </h4>
                  <div className="flex gap-3 text-sm text-fg-muted">
                    <span>{tx.min(tpl.minutes)}</span>
                    <span>{tx.pts(tpl.points)}</span>
                  </div>
                  {tpl.description && (
                    <p className="truncate text-sm text-fg-muted">{tpl.description}</p>
                  )}
                </div>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  onClick={() => void addDayTask(date, tpl.id)}
                  aria-label={t.team.plan.addToDay(tpl.title)}
                  title={t.team.plan.addToDay(tpl.title)}
                >
                  <CalendarPlus className="h-4 w-4" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  onClick={() => setDialog({ template: tpl })}
                  aria-label={tx.edit(tpl.title)}
                  title={tx.edit(tpl.title)}
                >
                  <Pencil className="h-4 w-4" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  onClick={() => void remove(tpl)}
                  aria-label={tx.remove(tpl.title)}
                  title={tx.remove(tpl.title)}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </li>
            ))}
          </ul>
        )}
      </CardBody>
      {dialog && <TemplateDialog template={dialog.template} onClose={() => setDialog(undefined)} />}
    </Card>
  );
}
