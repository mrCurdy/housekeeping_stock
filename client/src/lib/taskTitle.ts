import type { StockData } from '@app/shared';

/** A task's title on screen: the built-in General cleaning (stored '' until renamed) shows `name`. */
export const taskTitle = (x: { title: string; kind?: string }, name: string): string =>
  x.kind === 'cleaning' && !x.title.trim() ? name : x.title;

/**
 * The dataset as shown: the unrenamed built-in cleaning task (library and day cards) gets its
 * translated title. Unchanged data is returned as it is.
 */
export function withTaskTitles(data: StockData, name: string): StockData {
  const team = data.team;
  if (!team) return data;
  const fill = <T extends { title: string; kind?: string }>(x: T): T =>
    taskTitle(x, name) === x.title ? x : { ...x, title: name };
  const templates = team.templates.map(fill);
  const days = Object.fromEntries(
    Object.entries(team.days).map(([date, tasks]) => [date, tasks.map(fill)]),
  );
  return { ...data, team: { ...team, templates, days } };
}
