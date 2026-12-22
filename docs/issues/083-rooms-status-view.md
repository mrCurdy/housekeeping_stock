# 083 — /rooms Status tab: non-green rooms per unit

| Type    | Severity | Area               | Size | Status | Depends on | Reported        |
| ------- | -------- | ------------------ | ---- | ------ | ---------- | --------------- |
| feature | P2       | shared · ui · i18n | M    | fixed  | 082        | user 2026-12-22 |

**Kickoff:** `Fix issue 083 (docs/issues/083-rooms-status-view.md) using the fix-issue skill.`

## Problem / request

The Status tab (see #082) lists every room unit with the rooms that are **not green** for it, so
the admin sees what still needs work and fixes it on the spot. Example: unit "Door" has red in rooms
301, 302, 305 → the Door card shows those three rows (room number + status selector). Green rooms
never show. Units with no non-green room are hidden. Yellow with no rooms: not shown.

## Evidence

- `client/src/pages/rooms/roomView.ts:52-93`: `allGreen`, `viewRooms`, `unitStatusOf` (unstored = first status).
- `client/src/pages/rooms/RoomCard.tsx:165`: status `Select` per unit; `:193` `WhoDialog` before a change.
- `client/src/pages/rooms/WhoDialog.tsx:26-30`: required name, optional note, Cancel sends nothing.

## Expected

- One card per **unit** (room unit name, its group as a small label), in the order chosen by sort.
- Inside: one row per **non-green** room of that unit: room number, status `Select` (room's current
  status for this unit). Rows sorted by room number (natural order).
- Hidden: units with zero non-green rooms; green rooms (always).
- Changing a row's status goes through `WhoDialog` (name required). If the new status is green the
  row disappears at once; if it is another non-green colour it stays in its new place.
- Toolbar: **Sort** = "By status" (red first, then other colours, then yellow → by colour order of
  `roomStatuses`) or "By number of rooms" (most non-green rooms first); ties by unit order.
  **Filter by group**: one unit group or All (`roomUnitGroups`), like the level filter. Both remembered
  per device (`rooms.status` in localStorage, same pattern as `useRoomView`).
- Empty result: EmptyState "Nothing to fix" with the Show all button (clears the group filter).
- No new data: only `roomView`-style derivations over `unitStatus`.

## Plan

1. Shared/pure (`client/src/pages/rooms/`): `statusView.ts` — `statusUnits(data, view)` returning
   `{ unit, rooms: Room[] }[]`, `sortStatusUnits`; unit tests first.
2. `useStatusView.ts` (localStorage), `StatusUnitCard.tsx`, `StatusTab.tsx`; reuse `WhoDialog`.
3. i18n (en/et/ru) for sort/filter labels, empty state, card labels.
4. Docs: `docs/behaviour.md` `/rooms` Status section; `docs/structure.md`; `ui` skill page files.

## Tests first

- `client/src/pages/rooms/statusView.test.ts`: "units with no non-green room are hidden";
  "green rooms never listed"; "rows sorted by room number"; "sort by status: red before yellow";
  "sort by number of rooms: most first"; "group filter keeps only that group's units".
- `client/src/pages/rooms/StatusTab.test.tsx`: "changing a row to green removes it after WhoDialog
  confirm"; "Cancel in WhoDialog changes nothing".

## Files likely touched

- `client/src/pages/rooms/statusView.ts` (+ test), `useStatusView.ts`, `StatusUnitCard.tsx`,
  `StatusTab.tsx` (+ test), `client/src/i18n/{en,et,ru}.ts`, `docs/behaviour.md`, `docs/structure.md`

## Docs to update

`docs/behaviour.md` (`/rooms` Status) · `docs/structure.md` (files) · skill `ui` (page files).

## Manual check

Admin, `/rooms` Status: a red room appears under its unit; set it green → row gone; unit with all
green disappears; sort toggle reorders; group filter; reload keeps sort and group; phone width; et/ru.

## Resolution

`/rooms` Status tab: `statusView.ts` (pure), `useStatusView.ts`, `StatusTab.tsx`, `StatusUnitCard.tsx`; placeholder text removed (en/et/ru).
Tests: `statusView.test.ts` (7), `StatusTab.test.tsx` (2).
"By status" = red, other colours, yellow (as written in Expected); inside a tier, status list order. Show all appears only when a group is chosen; no units = the "No room units" state.
