# 254 — The opening cleaning dialog blinks darker at the end of its animation

| Type | Severity | Area | Size | Status | Depends on | Reported         |
| ---- | -------- | ---- | ---- | ------ | ---------- | ---------------- |
| bug  | P3       | ui   | S    | fixed  | –          | #251, 2026-12-28 |

**Kickoff:** `Fix issue 254 (docs/issues/254-dialog-open-blink.md) using the fix-issue skill.`

## Problem / request

The room dialog on General cleaning gets darker for a moment at the end of its opening animation.
Same cause as #251.

## Evidence

- `client/src/lib/cardMorph.ts`, `onSettle`: the dialog got `data-morph-shell="back"` (200 ms fade in)
  while the shape under it faded out in 160 ms, over the dim backdrop.
- Frame captures, moves slowed 8x, pixel in the dialog's padding, phone 390 and desktop 1280:
  light 255 -> 243 -> 255, dark 29 -> 26 -> 29.
- The inline room card and page switches (`morphDom.ts`) have the same overlap over the page's own
  background and dip by 1 to 3 levels of 255: not visible, left as they are.

## Expected

The dialog stays evenly coloured to the end of the move.

## Plan

1. `ui`: on opening, a dialog takes its box back at once, as windows already do.

## Tests first

- `client/src/pages/rooms/RoomMorph.test.tsx`: "Cleaning: the dialog is opaque before the shape under
  it fades"

## Files likely touched

- `client/src/lib/cardMorph.ts`

## Docs to update

`docs/behaviour.md` (room cards, #153).

## Manual check

Cleaning page, light and dark: open a room and watch the end of the move.

## Resolution

A dialog drops `data-morph-shell` at `CARD_MORPH_MS`, like a window. Test added (failed with `back`
first). Frame captures after the fix: no dip.
