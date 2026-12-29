# 100 — Stock Overview: the mouse wheel scrolls the table sideways

| Type   | Severity | Area | Size | Status | Depends on | Reported        |
| ------ | -------- | ---- | ---- | ------ | ---------- | --------------- |
| change | P2       | ui   | S    | fixed  | –          | user 2026-12-28 |

**Kickoff:** `Fix issue 100 (docs/issues/100-overview-wheel-scroll.md) using the fix-issue skill.`

## Problem / request

> «Сделай так что бы внутри контейнера скролилось горизонтально колёсиком мышки»

Read as the Stock Overview table (desktop), the container discussed just before.

## Evidence

- `client/src/pages/stock/OverviewCard.tsx` scroller: `overflow-x-auto scrollbar-thick`, only the bar or
  Shift+wheel scroll it

## Expected

- A vertical wheel over the Overview table scrolls it sideways (down = later days); the page doesn't move.
- At either end (or with nothing to scroll) the wheel scrolls the page as usual.
- Shift+wheel, touchpad sideways swipes, Ctrl+wheel zoom and touch are unchanged.

## Plan

1. ui (skill `ui`): a non-passive `wheel` listener on the scroller (React's `onWheel` can't
   `preventDefault`); handle `deltaMode` lines; respect the card's smooth day scrolling.

## Tests first

- `client/src/pages/Stock.test.tsx`: "the wheel over the overview scrolls it sideways and leaves the page at
  the ends"

## Files likely touched

- `client/src/pages/stock/OverviewCard.tsx`, `client/src/pages/Stock.test.tsx`

## Docs to update

`docs/behaviour.md` (Stock overview).

## Manual check

Desktop /stock: wheel over the Overview, then past its ends.

## Resolution

`OverviewCard` adds a non-passive `wheel` listener on its scroller: vertical delta (pixels, lines or
pages) moves `scrollLeft`; not cancelled at either end, with Shift/Ctrl, or on sideways swipes.
Test: `Stock.test.tsx` "the wheel over the overview scrolls it sideways and leaves the page at the ends".
