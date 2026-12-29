# 088 — Status: a room chip opens its room card on Inspection, unit group expanded

| Type    | Severity | Area | Size | Status | Depends on | Reported        |
| ------- | -------- | ---- | ---- | ------ | ---------- | --------------- |
| feature | P2       | ui   | M    | fixed  | 086, 087   | user 2026-12-25 |

**Kickoff:** `Fix issue 088 (docs/issues/088-status-chip-opens-room-card.md) using the fix-issue skill.`

## Problem / request

On the Status tab (`/rooms`), each room chip inside a unit card opens a status menu. The admin
wants a press on the room chip to open that room's card on the Inspection tab instead, with the
unit's group expanded in the card, so the room's full context (all its units) is one click away.
Same principle as the 086 split view. Reading taken by the dispatcher: the chip press replaces the
status menu; status is still changed from the room card (its unit select, with WhoDialog).

## Evidence

- `client/src/pages/rooms/StatusUnitCard.tsx:19` `RoomChip`: a `Dropdown` of statuses on press; `onPick` → `StatusTab` `WhoDialog`.
- `client/src/pages/rooms/StatusTab.tsx:66`: `setPending` / `WhoDialog` exist only for chip picks.
- `client/src/pages/Rooms.tsx:9`: tabs `status` / `inspection` from the URL path (`/rooms/inspection`).
- `client/src/pages/rooms/Inspection.tsx:35`: `openId` starts as null (no way to open a room from outside yet).
- `client/src/pages/rooms/RoomCard.tsx`: unit groups collapsible after 087 (state per card).

## Expected

- Press a room chip on Status → navigate to `/rooms/inspection?room=<roomId>&unit=<unitId>`
  (URL, so reload and back keep it).
- Inspection opens that room: on desktop it is the right-hand card (086); compact mode opens it
  inline; full-card mode scrolls the card into view.
- The group that contains `unit` is expanded in that card (087); other groups keep their state.
- If the level filter or search hides the room, they reset (level All, search cleared) for this
  navigation only; the view preferences stored per device are updated as the reset does.
- Chip press no longer opens a status menu; a status change is made in the card's unit select (WhoDialog as today).
- Chip labels/aria stay the same; the chip is still a button with its room number and status colour.
- Unknown room id in the URL → nothing opens, no error.

## Plan

1. client only; no shared, server or db change.
2. `StatusUnitCard.tsx`: `RoomChip` becomes a plain button; `onOpen(roomId, unitId)` prop replaces `onPick`. Drop the `Dropdown` import if unused.
3. `StatusTab.tsx`: remove `pending` and the `WhoDialog` for chips; navigate with `useNavigate` to `/rooms/inspection?room=…&unit=…`.
4. `Inspection.tsx`: read `room` and `unit` search params once per navigation (keyed by `location.key`); set `openId`; reset filters when the room is hidden; pass the unit to the card.
5. `RoomCard.tsx`: prop `focusUnitId`; on change (per navigation key) remove its group from the collapsed set. Keep `scrollIntoView` for the full-card mode.
6. i18n: nothing new expected (skill `i18n` if a label is added).
7. Skill `ui` for the navigation/state pattern; keep the rule "pages never redirect by role" (Status stays admin-only).

## Tests first

- `client/src/pages/rooms/StatusTab.test.tsx`: "a room chip opens the room on Inspection with its unit's group expanded" (replace the old menu test).
- `client/src/pages/Rooms.test.tsx`: "?room=&unit= opens that card on desktop and expands the unit's group".
- `client/src/pages/Rooms.test.tsx`: "a room hidden by the level filter resets the filter when opened from Status".
- `client/src/pages/Rooms.test.tsx`: "an unknown room id opens nothing".

## Files likely touched

- `client/src/pages/rooms/StatusUnitCard.tsx`, `StatusTab.tsx`, `Inspection.tsx`, `RoomCard.tsx`
- `client/src/pages/rooms/StatusTab.test.tsx`, `client/src/pages/Rooms.test.tsx`

## Docs to update

`docs/behaviour.md` ("`/rooms` Room statuses": Status chip press → Inspection card) · skill `ui` if the navigation pattern is new · `docs/structure.md` only if a file is added.

## Manual check

Admin: Status tab → press a room chip → Inspection opens, that room's card on the right (desktop) or in place (phone compact), its unit's group expanded. Change the status in the card with its select. Back button returns to Status. Reload on `?room=…` keeps the card open. Et/ru unchanged.

## Resolution

- A Status chip is a plain button that navigates to `/rooms/inspection?room=&unit=`; the status menu and `StatusTab`'s `WhoDialog` are gone.
- `Inspection` reads `room` once on mount (the tab mounts fresh on every arrival); `useRoomView(levels, number)` resets a hiding level filter; `RoomCard` `reveal` scrolls it into view.
- Differs from the plan: no `focusUnitId`/`location.key`. A fresh card has every unit group open and the search empty, so `unit` is only carried in the URL.
- Tests: `StatusTab.test.tsx` (menu tests replaced), 4 new in `Rooms.test.tsx`.
