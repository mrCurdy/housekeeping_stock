/** Lower-cased text without accents ("Café" → "cafe"), for search that ignores case and accents. */
export const foldText = (s: string) =>
  s
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();

/** Whether any of `fields` contains `query` (case- and accent-insensitive; an empty query matches). */
export function matchesText(query: string, ...fields: string[]) {
  const q = foldText(query.trim());
  return !q || fields.some((f) => foldText(f).includes(q));
}
