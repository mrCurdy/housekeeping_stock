# 090 — Status: a room chip opens its card beside the units, on the Status tab

| Type    | Severity | Area | Size | Status | Depends on | Reported        |
| ------- | -------- | ---- | ---- | ------ | ---------- | --------------- |
| feature | P2       | ui   | M    | fixed  | 088        | user 2026-12-25 |

**Kickoff:** `Fix issue 090 (docs/issues/090-status-room-card-split.md) using the fix-issue skill.`

## Problem / request

Issue 088 made a Status room chip jump to the Inspection tab. The admin wants to stay on Status:
pressing a room chip inside a unit opens that room's big card, on the left, with the units on the
right, the same split as Inspection (086).

## Evidence

- `client/src/pages/rooms/StatusTab.tsx:116`: chip press → `navigate('/rooms/inspection?room=…&unit=…')` (added by 088).
- `client/src/pages/rooms/StatusTab.tsx:111`: units grid `grid-cols-1 sm:grid-cols-2 xl:grid-cols-3`, full width.
- `client/src/pages/rooms/Inspection.tsx:40`: reads `?room=&unit=` via `useSearchParams`; only 088 uses it.
- `client/src/pages/rooms/Inspection.tsx` desktop split (086): `grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]`, sticky card `max-h-[calc(100dvh-5.5rem)] overflow-y-auto`. Reuse the same wrapper.
- `client/src/pages/rooms/RoomCard.tsx`: already used standalone by Inspection; the card's unit selects change status (WhoDialog).

Decision (user, 2026-12-25): the room card goes on the RIGHT and the unit grid on the LEFT. Same split
as Inspection (086): the grid takes the left column, the card the right column.

## Expected

- Status tab stays selected when a chip is pressed; the URL stays `/rooms`.
- Width ≥ `lg`: on the first chip press the page splits: the unit grid on the left, the room's `RoomCard`
  on the right (sticky, scrolls on its own). The pressed chip is highlighted (ring, semantic colour).
  Pressing another chip switches the card. The card's × closes the split and returns the grid to full width.
- Before any press, no card: the grid is full width as now.
- Below `lg`: the card appears above the unit grid (full width), with ×; a chip press scrolls it into view.
- Status changes still happen in the card (its unit select, WhoDialog). Inspection is unchanged.
- Remove the 088 navigation and the now-unused `?room=&unit=` reading in `Inspection.tsx` (unless
  something else reads them; check with grep first).

## Plan

1. client only; no shared, server or db change.
2. `StatusTab.tsx`: state `openRoom: { roomId, unitId } | null`; drop `useNavigate` for chips; on `lg`
   wrap in the same two-column layout as `Inspection.tsx`; the card is `RoomCard` with an `onClose` (×).
3. `StatusUnitCard.tsx`: `RoomChip` gets a `selected` prop (ring/highlight, `aria-pressed`).
4. `Inspection.tsx`: remove the `useSearchParams` open logic added by 088 (keep the rest, incl. 086 split).
5. Skill `ui` and `docs/behaviour.md` (Status section: chip press → split card; remove the 088 wording).
6. No new i18n keys expected; if the close button needs a label, reuse `tx.filter.closeRoom` pattern (skill `i18n`).

## Tests first

- `client/src/pages/rooms/StatusTab.test.tsx`: "a chip press keeps the Status tab and opens the room card beside the units" (URL stays `/rooms`; card with the room number is shown).
- `client/src/pages/rooms/StatusTab.test.tsx`: "pressing another chip switches the card and highlights that chip".
- `client/src/pages/rooms/StatusTab.test.tsx`: "× closes the card".
- `client/src/pages/Rooms.test.tsx`: the 088 navigation tests are replaced (no `/rooms/inspection` after a chip press).

## Files likely touched

- `client/src/pages/rooms/StatusTab.tsx`, `StatusUnitCard.tsx`, `Inspection.tsx`
- `client/src/pages/rooms/StatusTab.test.tsx`, `client/src/pages/Rooms.test.tsx`
- `docs/behaviour.md`

## Docs to update

`docs/behaviour.md` ("`/rooms` Room statuses" Status section) · skill `ui` only if the split pattern needs a note.

## Manual check

Admin, Rooms → Status: press a room chip → the card opens on the right, the units stay on the left, the chip is highlighted; press another chip → card switches; × → back to the full grid. Change the status in the card. Phone width: card above the grid. Inspection still works as before.

## Resolution

A Status chip now opens `RoomCard` in the tab (units left, card right from `lg`; card above below `lg`, scrolled to on every press); the chip has `aria-pressed` and a ring.
Removed 088's navigation, the `?room=` reading, `RoomCard`'s `reveal` and `useRoomView`'s `show` (nothing else used them).
Tests: 4 in `StatusTab.test.tsx`; the 088 tests in `Rooms.test.tsx` removed.
