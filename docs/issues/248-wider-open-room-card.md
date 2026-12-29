# 248 — The open room card beside the list is too narrow

| Type   | Severity | Area | Size | Status | Depends on | Reported        |
| ------ | -------- | ---- | ---- | ------ | ---------- | --------------- |
| change | P2       | ui   | S    | fixed  | –          | user 2026-12-28 |

**Kickoff:** `Fix issue 248 (docs/issues/248-wider-open-room-card.md) using the fix-issue skill.`

## Problem / request

"Make the minimum width of the open room card wider." Screenshot: Inspection split view, the card is
about 300 px and unit names break mid-word ("Дверно-е обрамление") next to the status select.

## Evidence

- `pages/rooms/Inspection.tsx` and `StatusTab.tsx`: `grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]`, no minimum.
- `lib/useSplit.ts`: `SPLIT_MIN = 560`, so the card can be 297 px.

## Expected

- The card beside a list is at least 448 px (28rem); the list takes the rest.
- Where the list would get less than three tiles (232 px) there is no split: the card opens in
  place / above the units, as before. So `SPLIT_MIN` = 448 + 16 + 232 = 696.
- Inspection and Status; no horizontal overflow; phones unchanged; animations keep working.

## Tests first

- `lib/useSplit.test.tsx`: 627 px of content is "in place", 696 px "side by side"; the split
  columns give the card a 28rem minimum.

## Files likely touched

- `lib/useSplit.ts`, `pages/rooms/Inspection.tsx`, `pages/rooms/StatusTab.tsx`, `docs/behaviour.md`

## Manual check

Rooms, Inspection and Status, Russian, desktop: open a card, long unit names wrap between words only.

## Resolution

The card beside a list is now at least 28rem (448 px; before, 297 px at the narrowest split):
`SPLIT_COLS` and `SPLIT_MIN = 696` in `lib/useSplit.ts`, used by Inspection and Status. Under 696 px
of content the card opens in place / above the units, as before. Tests: `lib/useSplit.test.tsx`.
Checked by screenshots at 390, 768, 900, 1024, 1100, 1280, 1440 and 1920 px: no overflow.
