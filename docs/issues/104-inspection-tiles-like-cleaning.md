# 104 — Inspection grid: room tiles same style and size as General cleaning

| Type   | Severity | Area | Size | Status | Depends on | Reported        |
| ------ | -------- | ---- | ---- | ------ | ---------- | --------------- |
| change | P2       | ui   | S    | fixed  | 095        | user 2026-12-28 |

**Kickoff:** `Fix issue 104 (docs/issues/104-inspection-tiles-like-cleaning.md) using the fix-issue skill.`

## Problem / request

> «make room cards same style, size as on the general cleaning page»

Screenshot (/rooms Inspection, grid view, Aurora): big plain white tiles with a neutral border; only the
small wrench is coloured. /cleaning tiles are smaller, with a status-coloured border and soft fill.

## Evidence

- `client/src/pages/rooms/RoomTile.tsx:40` neutral tile, `text-lg`, `p-2`
- `client/src/pages/cleaning/CleaningTile.tsx:36-43` `border-2`, `border` + `tint` + `auroraSoft`, `text-base`, `p-1.5`
- grid: `rooms/Inspection.tsx:120` (up to 10 columns) vs `pages/Cleaning.tsx:101` (up to 12)

## Expected

- All themes: `RoomTile` looks like `CleaningTile`: same border width, padding, text size, and border/fill
  coloured by the room's worst unit status (neutral when the room has no units).
- Full-width grid view uses the same columns and gap as Cleaning, so tiles are the same size. The split
  view's left column (a card open on desktop) uses the same tile style, sized close to it.
- Number, type, wrench, accessible names and the selected ring stay.

## Plan

1. ui (skill `ui`): share the tile and grid classes between the two pages rather than copying them.

## Tests first

- none meaningful in jsdom (styling): existing tests stay green.

## Files likely touched

- `client/src/pages/rooms/{RoomTile,Inspection}.tsx`, `client/src/pages/{Cleaning.tsx,cleaning/CleaningTile.tsx}`

## Docs to update

Skill `ui` if a shared file is added.

## Manual check

/rooms Inspection grid next to /cleaning: desktop and phone, all themes; open a card and see the tiles.

## Resolution

- New `pages/rooms/tiles.ts` (`roomTileClass`, `ROOM_TILE_GRID`) used by both pages; `RoomTile` is now coloured by `worstStatus`, `text-base`.
- Selected tile keeps the primary ring; its border stays in the status colour.
- Split view keeps its `minmax(5rem,1fr)` columns (already close in size).
- No new test (styling only); Rooms and Cleaning tests and the full check pass.
