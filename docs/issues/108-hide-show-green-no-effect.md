# 108 — Inspection: hide "Show green" where it has no effect

| Type   | Severity | Area | Size | Status | Depends on | Reported        |
| ------ | -------- | ---- | ---- | ------ | ---------- | --------------- |
| change | P2       | ui   | S    | fixed  | 105        | user 2026-12-28 |

**Kickoff:** `Fix issue 108 (docs/issues/108-hide-show-green-no-effect.md) using the fix-issue skill.`

## Problem / request

> «да, скрой кнопку Show green там где она не влияет»

Since 105 an opened room always lists all units, so on Inspection the button only changes the full cards
list below the desktop width.

## Evidence

- `client/src/pages/rooms/RoomFilters.tsx:70-76` the toggle; `Inspection.tsx` knows `desktop` and `view.mode`

## Expected

- Inspection: the button shows only when the full cards list is shown (not desktop, `mode: 'full'`); hidden
  in compact view and on desktop. The stored value is kept. Status tab unchanged.

## Plan

1. ui (skill `ui`): a prop on `RoomFilters`.

## Tests first

- `client/src/pages/Rooms.test.tsx`: "Show green is offered only in the full cards list"; adjust the 092 test.

## Files likely touched

- `client/src/pages/rooms/{RoomFilters,Inspection}.tsx`, `Rooms.test.tsx`

## Docs to update

`docs/behaviour.md` (`/rooms` filter bar).

## Manual check

Phone: switch View between cards and tiles; desktop: no button; Status still has it.

## Resolution

`RoomFilters` got a `showShowGreen` prop; `Inspection` passes it only above the full cards list (not desktop,
`mode: 'full'`, with units). The stored value is untouched. Tests: two new ones in `Rooms.test.tsx`
(compact/full, desktop); the 105 test no longer expects the button in compact view or on desktop.
