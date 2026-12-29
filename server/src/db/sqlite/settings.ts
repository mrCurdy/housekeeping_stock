import {
  DEFAULT_CLEAN_DAYS,
  DEFAULT_SALUTE_TEXT,
  isDefaultRolePermissions,
  isDefaultTeamLevels,
  stockCardOrder,
} from '@app/shared';
import type { SettingsRepo, StockCardRepo } from '../types';
import { type Ctx, createRows } from './rows';

/** The Stock page's card order. */
export function createStockCards(ctx: Ctx): StockCardRepo {
  const { writeStockCards } = createRows(ctx);
  return {
    async reorder(order) {
      return ctx.write(() => {
        const full = stockCardOrder(order);
        writeStockCards(full);
        return full;
      });
    },
  };
}

export function createSettings(ctx: Ctx): SettingsRepo {
  const { readSettings, writeSetting } = createRows(ctx);
  return {
    async read() {
      return readSettings();
    },
    async update(patch) {
      return ctx.write(() => {
        // A value equal to its default is not stored (`undefined` deletes the row)
        if (patch.saluteText !== undefined) {
          const word = patch.saluteText.trim();
          writeSetting('saluteText', word === DEFAULT_SALUTE_TEXT ? undefined : word);
        }
        if (patch.cleanGreenDays !== undefined) {
          const days = patch.cleanGreenDays;
          writeSetting('cleanGreenDays', days === DEFAULT_CLEAN_DAYS.green ? undefined : days);
        }
        if (patch.cleanYellowDays !== undefined) {
          const days = patch.cleanYellowDays;
          writeSetting('cleanYellowDays', days === DEFAULT_CLEAN_DAYS.yellow ? undefined : days);
        }
        if (patch.rolePermissions !== undefined) {
          const perms = patch.rolePermissions;
          writeSetting('rolePermissions', isDefaultRolePermissions(perms) ? undefined : perms);
        }
        if (patch.teamLevels !== undefined) {
          const levels = patch.teamLevels;
          writeSetting('teamLevels', isDefaultTeamLevels(levels) ? undefined : levels);
        }
        return readSettings();
      });
    },
  };
}
