# 172 — Status tab: the room chips are only as wide as the number

| Type   | Severity | Area | Size | Status | Depends on | Reported        |
| ------ | -------- | ---- | ---- | ------ | ---------- | --------------- |
| change | P2       | ui   | S    | fixed  | 170        | user 2026-12-28 |

**Kickoff:** `Fix issue 172 (docs/issues/172-status-chips-narrower.md) using the fix-issue skill.`

## Problem / request

"Make the buttons with the room numbers narrower, but so that the number fits." The screenshot: /rooms
Status, two chips per row stretched over the unit card.

## Evidence

- `client/src/pages/rooms/StatusUnitCard.tsx`: `minmax(4.5rem, 1fr)` columns, chips `w-full`

## Expected

A chip is just wide enough for its number (3–4 characters) and comfortable to tap, more of them per row.
Longer numbers widen their own chip; nothing is cut off.

## Plan

1. ui: chips in a wrapping row, own width with a minimum so that 3-digit numbers line up.

## Tests first

- `StatusTab.test.tsx`: the chip row wraps and a chip doesn't stretch

## Files likely touched

- `client/src/pages/rooms/StatusUnitCard.tsx`

## Docs to update

none

## Manual check

/rooms Status on phone and desktop: narrow chips in even columns, a long number ("Suite 12") is whole.

## Resolution

- Chips wrap in a row, at least 52 px wide (3 and 4 characters give the same width), wider for a longer number.
- Test in `StatusTab.test.tsx`; looked at in Chromium at 1100 and 375 px, no chip cuts its number.
