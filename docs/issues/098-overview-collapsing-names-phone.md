# 098 — Stock Overview on phones: the name column collapses on sideways scroll

| Type   | Severity | Area        | Size | Status | Depends on | Reported        |
| ------ | -------- | ----------- | ---- | ------ | ---------- | --------------- |
| change | P2       | ui · i18n   | M    | fixed  | –          | user 2026-12-28 |

**Kickoff:** `Fix issue 098 (docs/issues/098-overview-collapsing-names-phone.md) using the fix-issue skill.`

## Problem / request

> «когда прокручиваю горизонтально сток на мобиле, хочу что бы названия вещей сворачивались, и было больше
> места для данных»

Screenshot (phone, Aurora, admin): the pinned "Stock name" column takes over half of the Overview card.
Its last white cell also sticks out past the card's rounded bottom-left corner.

## Evidence

- `client/src/pages/stock/OverviewCard.tsx:115` `pinned`; names are `whitespace-nowrap`
- `OverviewCard.tsx:61` effect scrolls to the selected day on load/date change (so `scrollLeft > 0` at
  start: programmatic scrolls must not collapse; it measures the first `th` width)
- `OverviewCard.tsx` scroller div lacks `aurora:rounded-b-lg` (`components/ui/Table.tsx` has it)

## Expected

- Below the `sm` breakpoint, all themes: expanded on load; a user's sideways swipe collapses the name
  column to about 6.5rem (names wrap to max 2 lines, smaller text; per-room rows too; rooms still
  open/close). Scrolled to the very start, or a tap on the collapsed column header → expanded.
- Collapsing doesn't make the data jump or flicker; vertical page scroll doesn't collapse it.
- Desktop unchanged. Aurora: nothing sticks out past the card's bottom corners.

Decision: (user, 2026-12-28, after seeing it on a phone) on phones the name column is ALWAYS collapsed: no
expanded state, swipe detection or header button (replaces Expected, Plan and Tests first above and below).
About 7rem, so single words like «Пододеяльник» don't break.

## Plan

1. ui (skill `ui`): state in `OverviewCard`, user-scroll detection, narrow classes, header button.
2. i18n (skill `i18n`): the header button's aria-label in en/et/ru.

## Tests first

- `client/src/pages/Stock.test.tsx`: "overview name column collapses on a user's sideways scroll on a
  phone, and the header opens it again"; "the automatic scroll to the day doesn't collapse it"

## Files likely touched

- `client/src/pages/stock/OverviewCard.tsx`, `client/src/pages/Stock.test.tsx`, `client/src/i18n/*`

## Docs to update

`docs/behaviour.md` (Stock overview).

## Manual check

Phone: /stock, swipe the Overview sideways, tap the header, open an item's rooms; desktop unchanged.

## Resolution

Below `sm` the Overview name column is static `max-sm:` classes: 2-line names, smaller text, per-room rows too;
a long word widens the column (`min-w-min`) instead of breaking. Header keeps "Stock name" (wraps).
Scroller gets `aurora:rounded-b-lg`. No i18n change. Test in `Stock.test.tsx`.
