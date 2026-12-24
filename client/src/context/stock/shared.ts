import {
  createdName,
  type Localized,
  type NameLang,
  renameIn,
  type StockData,
} from '@app/shared';
import { api } from '@/lib/api';

/** A top-level part of the dataset an edit may change. */
export type DataKey = keyof StockData;

/**
 * The dataset after `fn` changed it. Only the `keys` it names are copied (deeply); every other
 * part is shared with `prev`, so an edit costs as much as the part it touches.
 */
export function editData(
  prev: StockData,
  keys: DataKey | DataKey[],
  fn: (d: StockData) => void,
): StockData {
  const next = { ...prev };
  const copy = next as Record<DataKey, unknown>;
  for (const k of [keys].flat()) copy[k] = structuredClone(prev[k]);
  fn(next);
  return next;
}

/** Changes the on-screen dataset at once; `fn` may change only the parts `keys` names. */
export type Edit = (keys: DataKey | DataKey[], fn: (d: StockData) => void) => void;

/** Runs a request while counting it as pending; on failure shows a toast and reloads. */
export type Send = <T>(
  request: () => Promise<T>,
  options?: { rethrow?: boolean },
) => Promise<T | undefined>;

export interface Deps {
  edit: Edit;
  send: Send;
  /** The UI language: renaming an item, room unit, type or status changes only its version. */
  lang?: NameLang;
  /** The current dataset, for mutations that compute the change before making it */
  data: StockData;
}

/** Renames `row` in place in `lang` (`renameIn`: only that language's version changes). */
export function renameRow(row: Localized, name: string, lang?: NameLang) {
  const next = renameIn(row, name, lang);
  row.name = next.name;
  if (next.names) row.names = next.names;
  else delete row.names;
}

/**
 * add / rename / remove for a list of named rows kept under `key`. `localized`: the rows have
 * per-language names, so a rename sends and changes only the current language's version, and a
 * new row is also stored in the current language (`createdName`, so it isn't marked untranslated).
 */
export function named<T extends { id: string; name: string }>(
  { edit, send, lang }: Deps,
  path: string,
  key: DataKey | DataKey[],
  list: (d: StockData) => T[],
  onRemove: (d: StockData, id: string) => void = () => {},
  localized = false,
) {
  return {
    add: async (name: string) => {
      const body = localized && lang ? { name, lang } : { name };
      const sent = await send(() => api.post<T>(path, body));
      const row = sent && (localized ? { ...sent, ...createdName(sent.name, lang) } : sent);
      if (row) edit(key, (d) => void list(d).push(row));
      return row;
    },
    rename: (id: string, name: string) => {
      edit(key, (d) => {
        const row = list(d).find((r) => r.id === id);
        if (!row) return;
        if (localized) renameRow(row, name, lang);
        else row.name = name;
      });
      void send(() => api.patch(`${path}/${id}`, localized && lang ? { name, lang } : { name }));
    },
    remove: (id: string) => {
      edit(key, (d) => {
        const rows = list(d);
        rows.splice(
          rows.findIndex((r) => r.id === id),
          1,
        );
        onRemove(d, id);
      });
      void send(() => api.delete(`${path}/${id}`));
    },
  };
}

/** `list` with the row at `from` moved to `to`, or null when either is out of range. */
export function moved<T>(list: readonly T[], from: number, to: number): T[] | null {
  const next = [...list];
  const [row] = next.splice(from, 1);
  if (row === undefined || to < 0 || to > next.length) return null;
  next.splice(to, 0, row);
  return next;
}

/** Puts `entry` into a newest-first list: before the first one on its day or earlier. */
export function insertNewest<T extends { date: string }>(list: T[], entry: T) {
  const at = list.findIndex((c) => c.date <= entry.date);
  list.splice(at < 0 ? list.length : at, 0, entry);
}
