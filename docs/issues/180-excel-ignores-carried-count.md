# 180 — Excel export ignores the stock carried over by pruning

| Type | Severity | Area | Size | Status | Depends on | Reported          |
| ---- | -------- | ---- | ---- | ------ | ---------- | ----------------- |
| bug  | P1       | ui   | S    | fixed  | –          | tester 2026-12-28 |

**Kickoff:** `Fix issue 180 (docs/issues/180-excel-ignores-carried-count.md) using the fix-issue skill.`

## Problem / request

The "Stock" sheet of the admin's Excel file starts every item at 0 on the first exported day. After
pruning, the stock lives in a carried-over count 3 days before that (and possibly in records on the
2 days between), so the Stock column differs from the app until the next count. With nothing
recorded in the exported days, the export says there is no history.

## Evidence

- `client/src/lib/excel.ts`: `historyRange` skips dates before `from`; `const running = items.map(() => 0)`
  with the comment "Nothing happened before the first exported day".
- `server/src/db/sqlite/index.ts` `pruneStockRows`: writes the carried `m` at today − 33;
  `from` = today − 30.
- Carried 50, income 5 yesterday: the app shows 55, the file 5.

## Expected

The Stock column equals `math.calculateTotal` for every exported day. An item with a non-zero stock
and no entry in the window is still exported (today's row).

## Plan

1. `client/src/lib/excel.ts`: start `running` from `math.calculateTotal(item, day before the first)`
   (0 when there is no data before it); export from `from`/today when only older data exists.

## Tests first

- `client/src/lib/harden.excel.test.ts`: both `it.fails('#180: …')`.

## Files likely touched

- `client/src/lib/excel.ts`

## Docs to update

`docs/behaviour.md` (Data and backups, Excel).

## Manual check

Admin: Excel, compare today's Stock column with the Stock page.

## Resolution

`excel.ts`: each item's running stock starts from `calculateTotal` of the day before the first
exported one; with non-zero stock from before the window, today is always exported (also when the
only data in the window is later than today). Tests: both tester tests plus one comparing every day
row with `calculateTotal`. The auth skill got a line on renaming permissions (dispatcher's request).
