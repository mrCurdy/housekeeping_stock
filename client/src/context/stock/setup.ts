import type { Group, Item, ItemPatchInput, Location } from '@app/shared';
import { api } from '@/lib/api';
import { named, renameRow, type Deps } from './shared';

/** Items, departure groups and count locations. */
export function setupMutations(deps: Deps) {
  const { edit, send, lang } = deps;
  const items = named<Item>(
    deps,
    '/items',
    ['items', 'records'],
    (d) => d.items,
    (d, id) => void delete d.records[id],
    true,
  );
  const groups = named<Group>(
    deps,
    '/groups',
    ['groups', 'groupRecords', 'items'],
    (d) => d.groups,
    (d, id) => {
      delete d.groupRecords[id];
      d.items.forEach((i) => delete i.multipliers[id]);
    },
  );
  const locations = named<Location>(deps, '/locations', 'locations', (d) => d.locations);
  return {
    addItem: items.add,
    removeItem: items.remove,
    updateItem: (id: string, patch: ItemPatchInput) => {
      edit('items', (d) => {
        const item = d.items.find((i) => i.id === id);
        if (!item) return;
        if (patch.name !== undefined) renameRow(item, patch.name, lang);
        for (const [g, qty] of Object.entries(patch.multipliers ?? {})) {
          if (qty) item.multipliers[g] = qty;
          else delete item.multipliers[g];
        }
      });
      const body = patch.name !== undefined && lang ? { ...patch, lang } : patch;
      void send(() => api.patch(`/items/${id}`, body));
    },
    addGroup: groups.add,
    renameGroup: groups.rename,
    removeGroup: groups.remove,
    addLocation: locations.add,
    renameLocation: locations.rename,
    removeLocation: locations.remove,
  };
}
