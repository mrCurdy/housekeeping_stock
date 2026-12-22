# 084 — /rooms Status: room chips in a grid, status dropdown

| Type   | Severity | Area      | Size | Status | Depends on | Reported        |
| ------ | -------- | --------- | ---- | ------ | ---------- | --------------- |
| change | P2       | ui · i18n | S    | fixed  | 083        | user 2026-12-22 |

**Kickoff:** `Fix issue 084 (docs/issues/084-rooms-status-chips-dropdown.md) using the fix-issue skill.`

## Problem / request

On `/rooms` Status (#083) each non-green room is a tall row with a full-width status `Select`, so unit
cards get long. The user wants each room as a compact button, like the Sort and Groups buttons, that
opens a dropdown of statuses, laid out in a grid inside the unit card.

## Evidence

- `client/src/pages/rooms/StatusUnitCard.tsx:50-72`: `<ul>` of `<li>` rows, each with a `Select` (`w-40`).
- `client/src/components/ui/Dropdown.tsx`: render-prop trigger + `items` (`label`, `onSelect`, `disabled`).
- `client/src/pages/rooms/LevelFilter.tsx:6-10`: `toggleProps` gives the button look used by Sort/Groups.
- `client/src/pages/rooms/StatusTab.tsx:127-138`: `onPick(roomId, statusId)` → `WhoDialog` unchanged.

## Expected

- Inside a unit card the non-green rooms are a **grid** of compact chips (room number only), wrapping
  to as many columns as fit, rows by room number as now.
- Each chip is a `Button` (`variant="outline"`, `size="sm"`, like the toolbar buttons) with the room
  number and the room's current status colour as a left border/soft tint (as the rows have now).
- Clicking a chip opens a `Dropdown` menu listing every status of `roomStatusList` (its colour and
  name). Picking one calls `onPick` → `WhoDialog` as today. Current status: marked and disabled.
- Chip `aria-label` keeps `tx.statusOf(unit, number)`. Card header, sort, group filter, WhoDialog,
  green-hiding: unchanged.
- No new data, no new route, no new i18n keys unless the menu needs a label (reuse `statusName`).

## Plan

1. `StatusUnitCard.tsx`: replace the `<ul>` with a grid `<div>` of chips; each chip is a `Dropdown`
   whose trigger is a `Button` (size sm, outline, status tint); items = status list.
2. Keep `StatusTab.tsx` and `WhoDialog` as they are.
3. Docs: `docs/behaviour.md` `/rooms` Status paragraph (one line: chips in a grid, status menu);
   `ui` skill page-files note only if it lists the card's layout.

## Tests first

- `client/src/pages/rooms/StatusTab.test.tsx`: "a room chip opens a status menu"; "picking a status
  asks WhoDialog first"; "the current status is disabled in the menu". Existing WhoDialog tests stay green.

## Files likely touched

- `client/src/pages/rooms/StatusUnitCard.tsx`, `client/src/pages/rooms/StatusTab.test.tsx`,
  `docs/behaviour.md`

## Docs to update

`docs/behaviour.md` (`/rooms` Status section) · or "none" if only the layout text changes.

## Manual check

Admin, `/rooms` Status: rooms show as small number buttons in a grid inside each unit card; click →
status menu; pick green → chip gone after the name dialog; phone width; dark mode colours.

## Resolution

`StatusUnitCard.tsx`: the rows are now an auto-fill grid of `RoomChip` buttons (outline sm, status stripe
and tint) that open a `Dropdown` of statuses (colour dot; current checked and disabled). The menu opens
to the left when it would leave the screen on the right. No new i18n keys.
Tests: 3 new in `StatusTab.test.tsx`; the 2 WhoDialog tests now pick through the menu.
