# 092 — Button: show or hide units with green status (Inspection on, Status off)

| Type    | Severity | Area | Size | Status | Depends on | Reported        |
| ------- | -------- | ---- | ---- | ------ | ---------- | --------------- |
| feature | P2       | ui   | M    | fixed  | 090, 091   | user 2026-12-25 |

**Kickoff:** `Fix issue 092 (docs/issues/092-show-green-units-toggle.md) using the fix-issue skill.`

## Problem / request

The admin wants a button that shows or hides the units with green status. On Inspection green units
are shown by default; on Status they are hidden by default. Screenshot: the Status unit cards with
yellow and red room chips and the open room card on the right (090).

## Evidence

- `client/src/pages/rooms/statusView.ts:71`: Status filters each unit's rooms to non-green (`!== 'green'`); no switch.
- `client/src/pages/rooms/RoomCard.tsx`: lists every unit of the room, green ones included; no filter.
- `client/src/pages/rooms/RoomFilters.tsx:60`: existing "Hide all-green rooms" (a room-level filter, `view.hideGreen`); keep it, it is a different thing.
- `client/src/pages/rooms/useRoomView.ts:29`, `useStatusView.ts:9`: per-device view state in localStorage (the pattern to follow).
- `client/src/pages/rooms/StatusTab.tsx:~60`: the sort / group button row where the new button goes.

## Expected

- A button "Show green" (toggle, `toggleProps` pressed state) on both tabs' filter rows.
- Inspection: default ON (green units shown in every room card). OFF → green unit rows are hidden in the cards.
- Status: default OFF (as now, green rooms are not shown). ON → green rooms appear as chips in their unit cards.
- The same switch governs the room card opened from Status (090/091): OFF hides its green units.
- Each tab keeps its own switch, remembered per device (its own localStorage key, like the other view settings).
- The existing "Hide all-green rooms" on Inspection is unchanged.
- Text in en/et/ru (skill `i18n`).

## Plan

1. shared: nothing (a view preference, not stored data).
2. client `rooms/roomView.ts` / `useRoomView.ts`: add `showGreen` (default true) to the Inspection view, stored per device.
3. client `rooms/statusView.ts` / `useStatusView.ts`: add `showGreen` (default false) to the Status view; `statusUnits` keeps green rooms when on.
4. `RoomCard.tsx`: prop `showGreen` (default true); hide the unit `<li>`s whose status is green when false; a card whose units are all hidden shows nothing extra (no empty-state text needed).
5. `RoomFilters.tsx` and `StatusTab.tsx`: the toggle button in each filter row; `StatusTab` passes `showGreen` to the card.
6. i18n: one label per locale.
7. Skill `ui`; `docs/behaviour.md` (both tabs' filter rows and the card).

## Tests first

- `client/src/pages/rooms/roomView.test.ts`: "showGreen off hides green units in the Inspection card" (or the pure rule).
- `client/src/pages/rooms/statusView.test.ts`: "showGreen on keeps green rooms per unit; off drops them".
- `client/src/pages/rooms/StatusTab.test.tsx`: "Status hides green by default; the button shows them; remembered per device".
- `client/src/pages/Rooms.test.tsx`: "Inspection shows green units by default; the button hides them".

## Files likely touched

- `client/src/pages/rooms/roomView.ts`, `useRoomView.ts`, `statusView.ts`, `useStatusView.ts`, `RoomCard.tsx`, `RoomFilters.tsx`, `StatusTab.tsx`
- their tests; `client/src/i18n/{en,et,ru}.ts`; `docs/behaviour.md`

## Docs to update

`docs/behaviour.md` (`/rooms`: Inspection filter bar, Status view, card) · skill `ui` and `i18n` as needed.

## Manual check

Inspection: green units show in cards; press the button → green unit rows disappear; reload → still off. Status: green rooms hidden; press the button → green chips appear in their unit cards and in the opened card. Et/ru labels. Phone: button fits the filter row.

## Resolution

"Show green" toggle on both tabs: Inspection `showGreen` in `rooms.view` (default on), Status in `rooms.status` (default off); `RoomCard` leaves out green units and groups with nothing else.
Tests: statusView, useRoomView, StatusTab, Rooms.
Differs from the plan: on the stored view, not `RoomView` (`viewRooms` doesn't use it). With it on, Status ranks green rooms last under "By status" and doesn't count them under "By number of rooms".
