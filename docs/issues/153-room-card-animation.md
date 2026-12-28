# 153 — Room cards grow out of the pressed tile and return into it

| Type    | Severity | Area | Size | Status | Depends on | Reported        |
| ------- | -------- | ---- | ---- | ------ | ---------- | --------------- |
| feature | P2       | ui   | M    | fixed  | 152        | user 2026-12-28 |

**Kickoff:** `Fix issue 153 (docs/issues/153-room-card-animation.md) using the fix-issue skill.`

## Problem / request

"Also something smooth for viewing the room cards", with the same soft outline as #152, as lively as
possible. Today a room card pops in, swaps and disappears at once.

## Evidence

- `client/src/pages/rooms/Inspection.tsx`: tile → side card (desktop) or a card in the grid (phone)
- `client/src/pages/rooms/StatusTab.tsx`: chip → card beside or above the units
- `client/src/pages/Cleaning.tsx`: tile → `CleaningDialog`

## Expected

- The card grows out of the pressed tile or chip and shrinks back into it on close (×, Esc, Cancel,
  backdrop). Another room: the open card flows into the new one; on desktop the new tile also merges into
  it and a drop returns to the old tile.
- Desktop: soft gooey outline, springs. Phone: size and position only, no goo. Reduced motion: instant.
- Real text is never blurred, taps are never blocked, fast clicks leave nothing behind. One number for the
  length.

## Plan

1. ui: `lib/cardMorph.ts` on the helpers of `morph.ts` / `morphDom.ts`; `CARD_MORPH_MS` in `morph.ts`.
2. ui: `pages/rooms/RoomMorph.tsx`, a wrapper like `PageMorph` (`getSnapshotBeforeUpdate`), used by the
   three places; tiles and chips are marked as doors.
3. ui: `Modal`: open before the wrapper measures it; Esc goes through React, so the dialog is still there.

## Tests first

- `client/src/pages/rooms/RoomMorph.test.tsx`: open, switch, close on Inspection, Status and Cleaning;
  phone without goo; reduced motion; fast clicks and leaving the page leave nothing behind

## Files likely touched

- the above, `RoomCard.tsx`, `RoomTile.tsx`, `StatusUnitCard.tsx`, `CleaningTile.tsx`, `PageMorph.tsx`,
  `styles/index.css`

## Docs to update

Skill `ui`, `docs/structure.md`, `docs/behaviour.md`.

## Manual check

- Rooms → Status: chip → card, another chip, ×. Inspection: tile after tile, quickly.
- General cleaning: tile → dialog, close with ×, Esc and a click outside.
- Phone, dark mode, reduced motion. Speed: `CARD_MORPH_MS` in `client/src/lib/morph.ts`.

## Resolution

- `lib/cardMorph.ts` (`openCard`, `closeCard`) + `pages/rooms/RoomMorph.tsx` around the tiles/chips and
  their card. Opening, the shapes are inside the card under its content (works in a dialog's top layer);
  closing, a layer over the page carries the shape and a dead copy of the content back to the tile.
- 650 ms + 160 ms for the outline to fade: `CARD_MORPH_MS` in `lib/morph.ts`.
- `Modal` opens in a layout effect, and Esc now calls `onClose` instead of closing the dialog natively
  (every dialog; same result).
- A tile that is gone after the change (filtered, turned green): the card shrinks into its own middle.
- Tests: `RoomMorph.test.tsx` (5). Checked frame by frame in headless Chromium, desktop and phone, on a
  throwaway instance; not in Firefox or Safari.
