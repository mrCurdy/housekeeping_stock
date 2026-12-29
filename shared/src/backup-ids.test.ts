import { describe, expect, it } from 'vitest';
import { backupSchema } from './schemas';

const twice = <T>(x: T) => [x, x];
const named = { id: 'a', name: 'A' };
const task = { id: 't', title: 'T' };

describe('#179: a backup that lists an id twice', () => {
  it.each<[string, object]>([
    ['items', { items: twice(named) }],
    ['departure groups', { groups: twice(named) }],
    ['count locations', { locations: twice(named) }],
    ['checklist tasks', { tasks: twice(named) }],
    ['task groups', { taskGroups: twice(named) }],
    ['rooms', { rooms: twice({ id: 'r', number: '1' }) }],
    [
      'room numbers',
      {
        rooms: [
          { id: 'r1', number: '1' },
          { id: 'r2', number: '1' },
        ],
      },
    ],
    ['room types', { roomTypes: twice(named) }],
    ['room units', { roomUnits: twice(named) }],
    ['unit groups', { roomUnitGroups: twice(named) }],
    ['room statuses', { roomStatuses: twice(named) }],
    [
      'room notes',
      {
        rooms: [
          { id: 'r1', number: '1' },
          { id: 'r2', number: '2' },
        ],
        roomNotes: {
          r1: [{ id: 'n', date: '2026-01-01', text: 'x' }],
          r2: [{ id: 'n', date: '2026-01-01', text: 'y' }],
        },
      },
    ],
    ['team members', { team: { members: twice(named) } }],
    ['team library', { team: { templates: twice(task) } }],
    ['day tasks', { team: { days: { '2026-01-01': [task], '2026-01-02': [task] } } }],
    ['day templates', { team: { dayTemplates: twice(named) } }],
    ['guides', { guides: { guides: twice({ id: 'g' }) } }],
    [
      'guide topics',
      { guides: { guides: [{ id: 'g' }], topics: twice({ id: 'p', guideId: 'g' }) } },
    ],
  ])('is refused: %s', (_, part) => {
    expect(backupSchema.safeParse({ items: [], ...part }).success).toBe(false);
  });
});
