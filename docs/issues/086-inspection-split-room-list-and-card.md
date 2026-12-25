# 086 — Inspection: room list on the left, open card on the right

| Type    | Severity | Area | Size | Status | Depends on | Reported        |
| ------- | -------- | ---- | ---- | ------ | ---------- | --------------- |
| feature | P2       | ui   | M    | fixed  | –          | user 2026-12-25 |

**Kickoff:** `Fix issue 086 (docs/issues/086-inspection-split-room-list-and-card.md) using the fix-issue skill.`

## Problem / request

On the Inspection tab (`/rooms/inspection`) the admin wants a split view on desktop: all rooms on
the left, the opened room's card on the right, and the opened room highlighted in the list.
Phones and tablets keep today's behaviour. Decided by the dispatcher (not yet confirmed): split from
the `lg` breakpoint up; the list always shows tiles there; the first visible room opens by default.

## Evidence

- `client/src/pages/rooms/Inspection.tsx:86`: compact mode already opens one card inline in the tile grid (`openId`).
- `client/src/pages/rooms/Inspection.tsx:99`: full mode renders every `RoomCard` in a grid (no selection).
- `client/src/pages/rooms/RoomTile.tsx:17`: tile has no selected state yet.
- `client/src/pages/rooms/RoomCard.tsx:99`: card has `onClose` / `className` props, used only by compact mode.

## Expected

- Width ≥ `lg`: left column = all visible rooms as tiles (grid, same filter/search/sort); right
  column = the open room's full `RoomCard`, sticky under the header.
- Exactly one room is open on desktop; the first visible room opens by default; when the open room
  is filtered out, the first visible one takes its place.
- The open room's tile is highlighted (`aria-current`/`aria-pressed`, a ring in a semantic colour).
- Clicking a tile switches the right card. No × on the desktop card (nothing to close).
- Below `lg`: unchanged (full cards in a grid, or compact tiles with the card opening in place).
- The full/compact toggle still applies below `lg`; on desktop the list is always tiles.

## Plan

1. client only; no shared, server or db change.
2. `RoomTile.tsx`: optional `selected` prop → highlight classes (semantic tokens only).
3. `Inspection.tsx`: on `lg` use a two-column layout (`lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]`
   or similar), the list of tiles on the left, `RoomCard` on the right with `lg:sticky`; state `openId`
   defaults to the first visible room (`useMediaQuery`-free: use CSS for layout, same `openId` state).
   Keep the existing below-`lg` branches as they are.
4. No new i18n keys expected; if a label is needed, add it in en/et/ru (skill `i18n`).
5. Skill `ui` for the layout rules; no new dependency.

## Tests first

- `client/src/pages/Rooms.test.tsx`: "inspection shows every room as a tile and the first room's card" (desktop width mock if the
  test setup supports it; otherwise assert the DOM structure: tiles and one card in the split container).
- `client/src/pages/Rooms.test.tsx`: "clicking a tile switches the card and highlights that tile".
- `client/src/pages/Rooms.test.tsx`: "when the open room is filtered out, the first visible room opens".

## Files likely touched

- `client/src/pages/rooms/Inspection.tsx`
- `client/src/pages/rooms/RoomTile.tsx`
- `client/src/pages/Rooms.test.tsx`

## Docs to update

`docs/behaviour.md` (section `/rooms` "Inspection", add the split view) · skill `ui` only if a new pattern appears · or "none" for `structure.md`.

## Manual check

Desktop width (≥ 1024 px): Inspection → list left, card right; tap another tile → card switches and the tile is highlighted. Filter a level out → card follows. Phone width: unchanged. Dark mode: highlight visible.

## Resolution

From `lg` up `Inspection.tsx` shows tiles left and one sticky `RoomCard` right; `RoomTile` got `selected` (`aria-current`, primary ring). Below `lg` unchanged.
Differs from the plan: the layout is switched by a small `lib/useIsDesktop.ts` (matchMedia), not CSS only, so cards are not rendered twice; the View toggle is hidden on desktop (it would do nothing).
Tests: three in `Rooms.test.tsx` ("inspection split view (desktop)").
