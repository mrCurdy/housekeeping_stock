import { roomStatusList, unitsByGroup } from '@app/shared';
import { CircleCheck, LayoutList } from 'lucide-react';
import { useId, useState } from 'react';
import { Link } from 'react-router';
import { Button, buttonVariants, Card, EmptyState } from '@/components/ui';
import { useI18n } from '@/context/I18nContext';
import { useStock } from '@/context/StockContext';
import { toggleProps } from './LevelFilter';
import { statusName } from './roomText';
import { StatusUnitCard } from './StatusUnitCard';
import { statusUnits, type StatusSort } from './statusView';
import { useStatusView } from './useStatusView';
import { WhoDialog } from './WhoDialog';

const SORTS = ['status', 'count'] as const satisfies readonly StatusSort[];

type Pending = { roomId: string; unitId: string; statusId: string } | null;

/**
 * The Status tab of `/rooms`: one card per unit with the rooms that are not green for it
 * (`statusView.ts`), sorted by status or number of rooms, optionally one unit group. A status
 * change first asks who did it (`WhoDialog`).
 */
export function StatusTab() {
  const { data, setUnitStatus } = useStock();
  const { t } = useI18n();
  const tx = t.rooms;
  const id = useId();
  const groups = unitsByGroup(data)
    .filter((g) => g.units.length > 0)
    .map((g) => g.group);
  const [view, setView] = useStatusView(groups.map((g) => g.id));
  const [pending, setPending] = useState<Pending>(null);

  if (data.roomUnits.length === 0) {
    return (
      <Card>
        <EmptyState
          icon={<LayoutList />}
          title={tx.noUnits}
          description={tx.noUnitsHint}
          action={
            <Link to="/settings" className={buttonVariants({ variant: 'outline' })}>
              {tx.openSettings}
            </Link>
          }
        />
      </Card>
    );
  }

  const units = statusUnits(data, view);
  const pendingUnit = pending && data.roomUnits.find((u) => u.id === pending.unitId);
  const pendingStatus = pending && roomStatusList(data).find((s) => s.id === pending.statusId);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <div
          role="group"
          aria-labelledby={`${id}-sort`}
          className="flex flex-wrap items-center gap-2"
        >
          <span id={`${id}-sort`} className="text-sm text-fg-muted">
            {tx.filter.sort}
          </span>
          {SORTS.map((sort) => (
            <Button
              key={sort}
              {...toggleProps(view.sort === sort)}
              onClick={() => setView({ sort })}
            >
              {tx.statusView[sort]}
            </Button>
          ))}
        </div>

        {groups.length > 1 && (
          <div
            role="group"
            aria-labelledby={`${id}-group`}
            className="flex flex-wrap items-center gap-2"
          >
            <span id={`${id}-group`} className="text-sm text-fg-muted">
              {tx.statusView.group}
            </span>
            <Button {...toggleProps(view.group === null)} onClick={() => setView({ group: null })}>
              {tx.filter.all}
            </Button>
            {groups.map((group) => (
              <Button
                key={group.id}
                {...toggleProps(view.group === group.id)}
                onClick={() => setView({ group: group.id })}
              >
                {group.name || t.settings.rooms.defaultGroup}
              </Button>
            ))}
          </div>
        )}
      </div>

      {units.length === 0 ? (
        <Card>
          <EmptyState
            icon={<CircleCheck />}
            title={tx.statusView.nothing}
            action={
              view.group !== null && (
                <Button variant="outline" onClick={() => setView({ group: null })}>
                  {tx.filter.showAll}
                </Button>
              )
            }
          />
        </Card>
      ) : (
        <div className="grid grid-cols-1 items-start gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {units.map((item) => (
            <StatusUnitCard
              key={item.unit.id}
              item={item}
              onPick={(roomId, statusId) => setPending({ roomId, unitId: item.unit.id, statusId })}
            />
          ))}
        </div>
      )}

      {pending && pendingUnit && pendingStatus && (
        <WhoDialog
          title={tx.who.statusTitle(pendingUnit.name, statusName(pendingStatus, tx.defaultStatus))}
          withNote
          onCancel={() => setPending(null)}
          onConfirm={(by, note) => {
            setUnitStatus(pending.roomId, pending.unitId, {
              status: pending.statusId,
              by,
              ...(note && { note }),
            });
            setPending(null);
          }}
        />
      )}
    </div>
  );
}
