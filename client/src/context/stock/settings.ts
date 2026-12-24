import {
  isDefaultRolePermissions,
  isDefaultTeamLevels,
  type SettingsPatchInput,
  type StockCard,
} from '@app/shared';
import { api } from '@/lib/api';
import type { Deps } from './shared';

/** App-wide preferences: the Stock page's card order and the Settings page. */
export function settingsMutations({ edit, send }: Deps) {
  return {
    setStockCards: (order: StockCard[]) => {
      edit('stockCards', (d) => void (d.stockCards = order));
      void send(() => api.put('/stock-cards/order', { order }));
    },
    updateSettings: (patch: SettingsPatchInput) => {
      edit('settings', (d) => {
        const saluteText = patch.saluteText?.trim();
        if (saluteText) d.settings.saluteText = saluteText;
        else if (patch.saluteText !== undefined) delete d.settings.saluteText;
        if (patch.cleanGreenDays !== undefined) d.settings.cleanGreenDays = patch.cleanGreenDays;
        if (patch.cleanYellowDays !== undefined) d.settings.cleanYellowDays = patch.cleanYellowDays;
        const perms = patch.rolePermissions;
        if (perms && !isDefaultRolePermissions(perms)) d.settings.rolePermissions = perms;
        else if (perms) delete d.settings.rolePermissions;
        const levels = patch.teamLevels;
        if (levels && !isDefaultTeamLevels(levels)) d.settings.teamLevels = levels;
        else if (levels) delete d.settings.teamLevels;
      });
      void send(() => api.patch('/settings', patch));
    },
  };
}
