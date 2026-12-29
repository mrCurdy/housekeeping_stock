/** Records and settings stay on the device: not part of `StockData` or the backup. */
export const STORAGE_KEY = 'fomka.brickgame';

/** Speed and level both go 1..MAX_STEP. */
export const MAX_STEP = 15;

export interface Saved {
  speed: number;
  level: number;
  sound: boolean;
  /** Best score by game letter. */
  records: Record<string, number>;
  /** The game chosen in the menu, by letter. */
  game?: string;
  /** The variant chosen for each game, by letter. */
  variants?: Record<string, number>;
}

type Store = Pick<Storage, 'getItem' | 'setItem'>;

export const defaultSaved = (): Saved => ({ speed: 1, level: 1, sound: false, records: {} });

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

const step = (v: unknown): number =>
  typeof v === 'number' && Number.isInteger(v) && v >= 1 && v <= MAX_STEP ? v : 1;

/** The positive whole numbers of a stored map. */
const positive = (v: unknown): Record<string, number> =>
  Object.fromEntries(
    Object.entries(isObject(v) ? v : {}).filter(
      (entry): entry is [string, number] =>
        Number.isSafeInteger(entry[1]) && (entry[1] as number) > 0,
    ),
  );

/** Reads the device's data; anything broken or blocked falls back to the defaults. */
export function loadSaved(store?: Store): Saved {
  try {
    const raw = (store ?? globalThis.localStorage).getItem(STORAGE_KEY);
    const data: unknown = JSON.parse(raw ?? 'null');
    if (!isObject(data)) return defaultSaved();
    const records = positive(data.records);
    const variants = positive(data.variants);
    return {
      speed: step(data.speed),
      level: step(data.level),
      sound: data.sound === true,
      records,
      ...(typeof data.game === 'string' && data.game ? { game: data.game } : {}),
      ...(Object.keys(variants).length ? { variants } : {}),
    };
  } catch {
    return defaultSaved();
  }
}

export function storeSaved(saved: Saved, store?: Store): void {
  try {
    (store ?? globalThis.localStorage).setItem(STORAGE_KEY, JSON.stringify(saved));
  } catch {
    // storage full or blocked: the game still works, the record is just not kept
  }
}
