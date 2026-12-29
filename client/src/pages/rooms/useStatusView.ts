// The Status tab view (sort, unit group, show green), remembered per device in localStorage.
import { useState } from 'react';
import type { StatusQuery } from './statusView';

const KEY = 'rooms.status';

export function loadStatusView(): StatusQuery {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<StatusQuery> | null;
    return {
      sort: v?.sort === 'count' ? 'count' : 'status',
      group: typeof v?.group === 'string' ? v.group : null,
      showGreen: v?.showGreen === true,
    };
  } catch {
    return { sort: 'status', group: null, showGreen: false };
  }
}

/** `groups` are the group ids offered now: a stored one that isn't among them shows as All. */
export function useStatusView(groups: readonly string[]) {
  const [stored, setStored] = useState(loadStatusView);
  const view: StatusQuery =
    stored.group !== null && !groups.includes(stored.group) ? { ...stored, group: null } : stored;

  const update = (patch: Partial<StatusQuery>) => {
    const next = { ...view, ...patch };
    setStored(next);
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
    } catch {
      // no storage: the view still works, it just isn't remembered
    }
  };
  return [view, update] as const;
}
