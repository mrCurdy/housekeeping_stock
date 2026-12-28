# 170 — Room tiles: smallest size, grouped by level, open card on the right

| Type   | Severity | Area | Size | Status | Depends on | Reported        |
| ------ | -------- | ---- | ---- | ------ | ---------- | --------------- |
| change | P2       | ui   | M    | fixed  | 153        | user 2026-12-28 |

**Kickoff:** `Fix issue 170 (docs/issues/170-room-tiles-groups-side-card.md) using the fix-issue skill.`

## Problem / request

The user's words, translated:

> Keep the room cards at the smallest size. Don't enlarge them, just add rows as the screen gets wider or
> narrower. Show them in groups by the first digit, separated by small vertical gaps. When a card opens,
> put the open one on the right and the tiles on the left. Animate it: closing, the card turns into the
> small one; opening, it transforms into the big one, in one animation style. Let me close the open card
> by clicking its title. Animate the rearranging too: tiles travel to their new places in the right order.

The screenshot: a ~980 px window with the menu open, where the card opens below the tiles.

## Evidence

- `client/src/pages/rooms/tiles.ts`: `ROOM_TILE_GRID`, 4 to 12 columns that stretch
- `client/src/pages/rooms/Inspection.tsx`: side by side only from 1024 px, the first room always open there
- `client/src/pages/rooms/RoomCard.tsx`: closes only with ×

## Expected

- Inspection and General cleaning: tiles always 72 px, as many per row as fit; one block per first
  character of the number with a small gap between blocks.
- Inspection and Status: the open card is right of the tiles or units whenever the content area is at least
  560 px wide (measured, so an open menu counts). Narrower (a real phone): the card stays in place.
- Nothing opens by itself any more: the card can be closed everywhere, with × or its title (a button).
- "Needs attention first" and "Dirty first" sort inside each block; blocks stay in level order.
- Tiles travel to their new places after opening, closing, sorting, filtering, searching and resizing;
  tiles that come or go grow and shrink. Reduced motion: instant.

## Plan

1. ui: `roomView.ts` `groupByLevel`, `tiles.ts` fixed grid, `RoomTiles` used by both pages.
2. ui: `lib/useSplit.ts` (measured width) for Inspection and Status; the desktop auto-open goes.
3. ui: `RoomCard` title as a button when it can close.
4. ui: `lib/reflow.ts`, used by `RoomMorph` on every update and resize.

## Tests first

- `roomView.test.ts`: `groupByLevel`
- `Rooms.test.tsx`, `Cleaning.test.tsx`: blocks, order inside them, nothing open at first, title closes
- `lib/reflow.test.ts`: tiles that moved, came and went
- `lib/useSplit.test.tsx`: side by side from 560 px of content

## Files likely touched

- the above, `StatusTab.tsx`, `Cleaning.tsx`

## Docs to update

`docs/behaviour.md` (Inspection, Status, General cleaning), `docs/structure.md`, skill `ui`.

## Manual check

- Inspection at ~980 px with the menu open: tile → card on the right, title → back into the tile.
- Sort, level, hide green, search, menu open/closed, window resize: tiles travel.
- General cleaning: the same blocks. A real phone: card in place.

## Resolution

- As planned. `RoomTiles` (blocks, 72 px tiles), `useSplit` (560 px of content), `Reflow` in `RoomMorph`.
- Decisions: nothing opens by itself on desktop any more, so tiles use the full width until one is pressed;
  the pressed tile stays in its block with a ring while its card is on the right; the sorts work inside
  each level, the full cards list still sorts across levels; the General cleaning card stays a dialog.
- Changed on purpose in old tests: the desktop auto-open and "no ×", and the "Dirty first" order.
- Tests: `reflow.test.ts` (3), `useSplit.test.tsx`, `groupByLevel`, 3 new cases in `Rooms.test.tsx`.
  Checked frame by frame at 980, 1280 and 390 px in headless Chromium.
