# 183 — Decimal quantities show as 10.100000000000001

| Type | Severity | Area   | Size | Status | Depends on | Reported        |
| ---- | -------- | ------ | ---- | ------ | ---------- | --------------- |
| bug  | P2       | shared | S    | fixed  | –          | test 2026-12-28 |

**Kickoff:** `Fix issue 183 (docs/issues/183-decimal-stock-float-noise.md) using the fix-issue skill.`

## Problem / request

Fractions are accepted ("2,5"), but sums are plain floating point, so Stock totals, the calculated consumption, the Overview, the Counter sum and Excel can show values such as 10.100000000000001 or 0.30000000000000004. All roles that see stock. The carried-over count written by pruning keeps the noise.

## Evidence

- `shared/src/stock.ts:30` `roomSum` adds with `+=`; `:46` `autoConsumption`; `:65` `total = prevTotal + income - consumption`, none rounded
- Count 10.3, consumption 0.2 the next day → `10.100000000000001`

## Expected

Every figure from `createStockMath` is rounded to a sensible number of decimals (e.g. 6), so decimal input gives decimal results.

## Plan

1. shared: round sums in `createStockMath` (`roomSum`, `autoConsumption`, `dayFigures.total`); check `AllRoomsTable` `removedSum` and the Overview removed-rooms row.
2. docs: `docs/behaviour.md` Stock calculation.

## Tests first

Turn these `it.fails` back into `it`:

- `shared/src/harden.stock.test.ts`: the three "#183: …" cases

## Files likely touched

- `shared/src/stock.ts`

## Docs to update

`docs/behaviour.md` (Stock calculation)

## Manual check

Count 10,3, then consumption 0,2 next day: Stock shows 10.1.

## Resolution

`roundQty` (6 decimals) on every sum in `createStockMath` and the two removed-rooms sums (counter table, Overview).
Tests: `harden.stock` three #183 cases (now `it`).
