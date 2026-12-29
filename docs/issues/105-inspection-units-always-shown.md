# 105 — Inspection: an opened room lists all its units

| Type | Severity | Area | Size | Status | Depends on | Reported        |
| ---- | -------- | ---- | ---- | ------ | ---------- | --------------- |
| bug  | P1       | ui   | S    | fixed  | 092        | user 2026-12-28 |

**Kickoff:** `Fix issue 105 (docs/issues/105-inspection-units-always-shown.md) using the fix-issue skill.`

## Problem / request

> «during inspection (tab) show green units inside the room as well» · «кнопка Show green прячет комнаты, но
> units почему то всегда спрятаны в этой вкладке»

Screenshot (phone, admin, /rooms Inspection, compact view): the open card of room 103 (all units green)
shows only the note field, no units. The "Show green" button looks unpressed.

## Evidence

- `client/src/pages/rooms/RoomCard.tsx:154` without `showGreen` green units and empty groups are left out
- `useRoomView.ts:41` the stored `showGreen: false` persists per device
- `RoomFilters.tsx:70-76` the toggle sits next to "Hide all-green rooms"

## Expected

- A room opened on Inspection (compact tile, desktop split card) always lists all its units, green
  included, whatever "Show green" says.
- The "Show green" button stays; the full (cards list) view keeps filtering by it.
- Status tab unchanged, including the card opened there.

Decision: user 2026-12-28, «в комнате должны быть все юниты». The button is kept; it only filters the
full view.

## Plan

1. ui (skill `ui`): the opened card (tile, desktop split) on Inspection gets no `showGreen`.

## Tests first

- `client/src/pages/Rooms.test.tsx`: stored `showGreen: false`, a tile opened in compact view and the
  desktop split card list the green units.

## Files likely touched

- `client/src/pages/rooms/Inspection.tsx`, `Rooms.test.tsx`

## Docs to update

`docs/behaviour.md` (`/rooms`).

## Manual check

Inspection with "Show green" off, phone (compact) and desktop: open an all-green room, its units are listed.

## Resolution

The opened card on Inspection (compact tile, desktop split) no longer gets `showGreen`, so it lists
every unit. Cause: "Show green" stored off filtered it. The button, the full view and the Status tab
are unchanged. Test: two cases in `Rooms.test.tsx` (compact tile, desktop split). Where the button
now has no visible effect: compact view and desktop.
