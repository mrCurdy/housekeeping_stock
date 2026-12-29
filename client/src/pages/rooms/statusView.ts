// The Status tab of /rooms: per unit, the rooms that are not green for it (or all, with showGreen). Pure, over loaded data.
import {
  roomStatusList,
  unitsByGroup,
  unitStatusOf,
  type Room,
  type RoomUnit,
  type RoomUnitGroup,
  type StockData,
} from '@app/shared';

/** `status` = units with the most urgent room first; `count` = most rooms first. */
export type StatusSort = 'status' | 'count';

export interface StatusQuery {
  sort: StatusSort;
  /** A unit group id, or null = all groups. */
  group: string | null;
  /** Green rooms are listed too. */
  showGreen: boolean;
}

export interface StatusUnit {
  unit: RoomUnit;
  group: RoomUnitGroup;
  /** The rooms not green for this unit (all with `showGreen`), by room number. Never empty. */
  rooms: Room[];
}

type ViewData = Pick<
  StockData,
  'rooms' | 'roomUnits' | 'roomUnitGroups' | 'roomStatuses' | 'unitStatus'
>;

const natural = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

/**
 * A unit's place under `status`: red, then the other colours, then yellow (within those in the
 * order of the status list), green last. The lowest of its rooms.
 */
function statusRank(data: ViewData, { unit, rooms }: StatusUnit): number {
  const statuses = roomStatusList(data);
  return Math.min(
    ...rooms.map((r) => {
      const { status } = unitStatusOf(data, r.id, unit.id);
      const tier =
        status.color === 'red'
          ? 0
          : status.color === 'yellow'
            ? 2
            : status.color === 'green'
              ? 3
              : 1;
      return tier * statuses.length + statuses.findIndex((s) => s.id === status.id);
    }),
  );
}

/** Sorted copy; ties keep the given (unit) order. */
export function sortStatusUnits(
  units: readonly StatusUnit[],
  data: ViewData,
  sort: StatusSort,
): StatusUnit[] {
  if (sort === 'count') {
    // green rooms (listed with `showGreen`) don't count
    const count = new Map(
      units.map((u) => [
        u,
        u.rooms.filter((r) => unitStatusOf(data, r.id, u.unit.id).status.color !== 'green').length,
      ]),
    );
    return [...units].sort((a, b) => count.get(b)! - count.get(a)!);
  }
  const rank = new Map(units.map((u) => [u, statusRank(data, u)]));
  return [...units].sort((a, b) => rank.get(a)! - rank.get(b)!);
}

/** The units with at least one room to list, filtered by group and sorted. */
export function statusUnits(data: ViewData, view: StatusQuery): StatusUnit[] {
  // by room number as a whole (2, 10, 101), not level by level
  const rooms = [...data.rooms].sort((a, b) => natural.compare(a.number, b.number));
  const units = unitsByGroup(data)
    .filter((g) => view.group === null || g.group.id === view.group)
    .flatMap(({ group, units }) =>
      units.map((unit) => ({
        unit,
        group,
        rooms: rooms.filter(
          (r) => view.showGreen || unitStatusOf(data, r.id, unit.id).status.color !== 'green',
        ),
      })),
    )
    .filter((u) => u.rooms.length > 0);
  return sortStatusUnits(units, data, view.sort);
}
