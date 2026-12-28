import { randomUUID } from 'node:crypto';
import { createdName, type Group, type Item, type Location, renameIn } from '@app/shared';
import type { ItemRepo, NamedRepo } from '../types';
import { type Ctx, createRows, namedRepo, namesJson } from './rows';

export function createItems(ctx: Ctx): ItemRepo {
  const { run, write } = ctx;
  const { nextPos, hasItem, readItem } = createRows(ctx);
  return {
    async create(name, lang) {
      return write(() => {
        const item: Item = { id: randomUUID(), ...createdName(name, lang), multipliers: {} };
        run(
          'INSERT INTO items (id, name, names, pos) VALUES (?, ?, ?, ?)',
          item.id,
          name,
          namesJson(item.names),
          nextPos('items'),
        );
        return item;
      });
    },
    async delete(id) {
      return write(() => {
        if (!run('DELETE FROM items WHERE id = ?', id).changes) return false;
        for (const t of ['multipliers', 'records', 'counts']) {
          run(`DELETE FROM ${t} WHERE item_id = ?`, id);
        }
        return true;
      });
    },
    async update(id, patch) {
      return write(() => {
        if (!hasItem(id)) return null;
        if (patch.name !== undefined) {
          const next = renameIn(readItem(id)!, patch.name, patch.lang);
          run(
            'UPDATE items SET name = ?, names = ? WHERE id = ?',
            next.name,
            namesJson(next.names),
            id,
          );
        }
        for (const [groupId, qty] of Object.entries(patch.multipliers ?? {})) {
          if (qty) {
            // A stale tab may still name a deleted group: nothing would ever remove that row.
            run(
              `INSERT INTO multipliers (item_id, group_id, qty)
               SELECT ?, id, ? FROM groups WHERE id = ?
               ON CONFLICT (item_id, group_id) DO UPDATE SET qty = excluded.qty`,
              id,
              qty,
              groupId,
            );
          } else run('DELETE FROM multipliers WHERE item_id = ? AND group_id = ?', id, groupId);
        }
        return readItem(id);
      });
    },
  };
}

export const createGroups = (ctx: Ctx): NamedRepo<Group> =>
  namedRepo<Group>(ctx, 'groups', (id) => {
    ctx.run('DELETE FROM departures WHERE group_id = ?', id);
    ctx.run('DELETE FROM multipliers WHERE group_id = ?', id);
  });

export const createLocations = (ctx: Ctx): NamedRepo<Location> =>
  namedRepo<Location>(ctx, 'locations', () => {});
