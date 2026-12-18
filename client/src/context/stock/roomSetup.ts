import {
  applyUnitMove,
  createdName,
  moveUnitTo,
  removeStatusIn,
  removeTypeIn,
  removeUnitGroupIn,
  removeUnitIn,
  type RoomColor,
  type RoomStatus,
  roomStatusList,
  type RoomStatusPatchInput,
  type RoomType,
  type RoomUnit,
  type RoomUnitGroup,
  type StockData,
  unitGroupList,
} from '@app/shared';
import { api } from '@/lib/api';
import { moved, named, renameRow, type Deps } from './shared';

/** The rooms' master setup (Settings): units, room types and statuses. */
export function roomSetupMutations(deps: Deps) {
  const { edit, send, data, lang } = deps;
  const units = named<RoomUnit>(
    deps,
    '/room-units',
    ['roomUnits', 'unitStatus'],
    (d) => d.roomUnits,
    (d, id) => removeUnitIn(d, id),
    true,
  );
  // Old data may have units without a group: their implied default group gets stored first
  const groups = named<RoomUnitGroup>(
    deps,
    '/room-unit-groups',
    'roomUnitGroups',
    (d) => (d.roomUnitGroups = unitGroupList(d)),
    () => {},
    true,
  );
  const types = named<RoomType>(
    deps,
    '/room-types',
    ['roomTypes', 'rooms'],
    (d) => d.roomTypes,
    (d, id) => removeTypeIn(d, id),
    true,
  );
  /** Moves a row of a master list and sends the new order. */
  const move =
    <K extends 'roomTypes' | 'roomStatuses'>(key: K, path: string, list: () => StockData[K]) =>
    (from: number, to: number) => {
      const next = moved<StockData[K][number]>(list(), from, to);
      if (!next) return;
      edit(key, (d) => void (d[key] = next as StockData[K]));
      void send(() => api.put(`${path}/order`, { ids: next.map((r) => r.id) }));
    };
  return {
    addRoomUnit: async (name: string, group: string) => {
      const body = lang ? { name, group, lang } : { name, group };
      const sent = await send(() => api.post<RoomUnit>('/room-units', body));
      const unit = sent && { ...sent, ...createdName(sent.name, lang) };
      if (unit) {
        edit(['roomUnits', 'roomUnitGroups'], (d) => {
          d.roomUnitGroups = unitGroupList(d);
          d.roomUnits.push(unit);
        });
      }
      return unit;
    },
    renameRoomUnit: units.rename,
    removeRoomUnit: units.remove,
    moveRoomUnit: (id: string, group: string, to: number) => {
      const next = moveUnitTo(data, id, group, to);
      if (!next) return;
      edit(['roomUnits', 'roomUnitGroups'], (d) => applyUnitMove(d, id, next));
      void send(() => api.put('/room-units/order', { ids: next.ids, move: { id, group } }));
    },
    addRoomUnitGroup: groups.add,
    renameRoomUnitGroup: groups.rename,
    removeRoomUnitGroup: (id: string) => {
      const probe = { roomUnits: data.roomUnits, roomUnitGroups: data.roomUnitGroups };
      if (removeUnitGroupIn(probe, id) !== true) return false;
      edit('roomUnitGroups', (d) => void removeUnitGroupIn(d, id));
      void send(() => api.delete(`/room-unit-groups/${id}`));
      return true;
    },
    moveRoomUnitGroup: (from: number, to: number) => {
      const list = moved(unitGroupList(data), from, to);
      if (!list) return;
      edit('roomUnitGroups', (d) => void (d.roomUnitGroups = list));
      void send(() => api.put('/room-unit-groups/order', { ids: list.map((g) => g.id) }));
    },
    addRoomType: types.add,
    renameRoomType: types.rename,
    removeRoomType: types.remove,
    moveRoomType: move('roomTypes', '/room-types', () => data.roomTypes),
    // While none is stored the defaults show; any status change stores the whole list
    addRoomStatus: async (name: string, color: RoomColor) => {
      const body = lang ? { name, color, lang } : { name, color };
      const sent = await send(() => api.post<RoomStatus>('/room-statuses', body));
      const status = sent && { ...sent, ...createdName(sent.name, lang) };
      if (status) {
        edit('roomStatuses', (d) => void (d.roomStatuses = [...roomStatusList(d), status]));
      }
      return status;
    },
    updateRoomStatus: (id: string, patch: RoomStatusPatchInput) => {
      edit('roomStatuses', (d) => {
        d.roomStatuses = roomStatusList(d).map((s) => {
          if (s.id !== id) return s;
          const next = { ...s, ...(patch.color && { color: patch.color }) };
          if (patch.name !== undefined) renameRow(next, patch.name, lang);
          return next;
        });
      });
      const body = patch.name !== undefined && lang ? { ...patch, lang } : patch;
      void send(() => api.patch(`/room-statuses/${id}`, body));
    },
    removeRoomStatus: (id: string) => {
      // The last one stays (the server would answer 409)
      const list = roomStatusList(data);
      if (list.length <= 1 || !list.some((s) => s.id === id)) return;
      edit(['roomStatuses', 'unitStatus'], (d) => void removeStatusIn(d, id));
      void send(() => api.delete(`/room-statuses/${id}`));
    },
    moveRoomStatus: move('roomStatuses', '/room-statuses', () => roomStatusList(data)),
  };
}
