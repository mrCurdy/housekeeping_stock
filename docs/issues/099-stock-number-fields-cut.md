# 099 — Stock table on phones: numbers cut off in their fields

| Type | Severity | Area | Size | Status | Depends on | Reported        |
| ---- | -------- | ---- | ---- | ------ | ---------- | --------------- |
| bug  | P1       | ui   | S    | fixed  | –          | user 2026-12-28 |

**Kickoff:** `Fix issue 099 (docs/issues/099-stock-number-fields-cut.md) using the fix-issue skill.`

## Problem / request

> «тут сделай поля для чисел пошире что б не обрзало»

Screenshot (phone, Aurora, admin, /stock, items table scrolled sideways): the Total stock fields are so
narrow that "139", "214", "200" are cut off.

## Evidence

- `client/src/pages/stock/ItemsCard.tsx:72-74`: `w-32`/`w-28` headers only; the table squeezes the columns,
  and Aurora's pill padding leaves too little room for the digits (`ClearableInput`, `CommitInput`)

## Expected

- Consumption, income and total fields have a minimum width that shows 5 characters (e.g. -1234) with the
  clear button, on a phone, in all themes; the table scrolls sideways instead of squeezing.
- Same check for the other number fields on /stock (departures amount, group items dialog).

## Plan

1. ui (skill `ui`): min widths on the fields/cells.

## Tests first

- none meaningful in jsdom (layout only): existing tests stay green.

## Files likely touched

- `client/src/pages/stock/{ItemsCard,DeparturesCard}.tsx`

## Docs to update

None.

## Manual check

Phone /stock in Aurora: three- and four-digit totals fully visible.

## Resolution

Items table consumption, income and total fields got `min-w-24`, departures amount `min-w-20`, so the
table scrolls sideways instead of squeezing them (all themes). Group items dialog fields: `shrink-0`.
No new test (layout only, as planned); existing tests pass. Looks not checked in a browser.
