# 185 — Stock card does not mark a negative total as a shortage

| Type | Severity | Area | Size | Status | Depends on | Reported        |
| ---- | -------- | ---- | ---- | ------ | ---------- | --------------- |
| bug  | P2       | ui   | S    | fixed  | –          | test 2026-12-28 |

**Kickoff:** `Fix issue 185 (docs/issues/185-items-card-shortage-not-red.md) using the fix-issue skill.`

## Problem / request

On the Stock page the legend says red = "Shortage (below zero)", but the Total column of the Stock (items) card shows a negative total in the calculated, typed or rooms colour. Only the Overview turns it red. All roles that see the page.

## Evidence

- `client/src/pages/stock/ItemsCard.tsx:141-144`: the class is `val-manual` / `val-rooms` / `val-calc`, never `val-short`
- `client/src/pages/stock/OverviewCard.tsx:241-242` uses `val-short`; `Legend.tsx` lists it for the page
- `docs/behaviour.md` Stock calculation: "Negative totals are shortages (`val-short`)"

## Expected

A total below zero in the Stock card uses `val-short` (checked first, as in the Overview).

## Plan

1. ui (`ui` skill): add the `total < 0` branch in `ItemsCard`.

## Tests first

Turn these `it.fails` back into `it`:

- `client/src/pages/harden.stock.test.tsx`: "#185: a negative total is marked as a shortage"

## Files likely touched

- `client/src/pages/stock/ItemsCard.tsx`

## Docs to update

none

## Manual check

Make a total negative (consumption above stock): red in Stock and Overview.

## Resolution

A negative total in the items card uses `val-short`, checked first.
Tests: `harden.stock` page #185 (now `it`).
