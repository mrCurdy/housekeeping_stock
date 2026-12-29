# 160 — Stock figures can be saved for any future year

| Type | Severity | Area        | Size | Status | Depends on | Reported   |
| ---- | -------- | ----------- | ---- | ------ | ---------- | ---------- |
| bug  | P2       | server · ui | S    | fixed  | –          | tester H07 |

**Kickoff:** `Fix issue 160 (docs/issues/160-far-future-stock-dates.md) using the fix-issue skill.`

## Problem / request

Counts, records and departures are accepted for any date, e.g. `9999-12-31`, although the date picker stops at today + 7. One such entry (a housekeeper or QR phone can make a count) stays forever, and the admin's Excel export then builds one row per day up to it (about 2.9 million), which freezes or crashes the tab.

## Evidence

- `PUT /api/counts/9999-12-31/:loc/:item`, `PATCH /api/records/:item/9999-12-31`, `PUT /api/departures/:group/9999-12-31` answer 200 (`server/src/routes/daily.ts`, only the date's shape is checked).
- `client/src/lib/excel.ts:13-27` `historyRange`: `last` is the latest date with data, without a cap, then `dateRange(first, last)`.
- Pruning only removes old dates, so the entry never goes away. (The Overview is capped at `maxDate`.)

## Expected

The three stock writes refuse a date far beyond what the app can select (400); the Excel export also ignores days past that limit, so an already stored or restored entry can't freeze it.

## Plan

1. shared: one limit next to the history constants (e.g. today + 7, plus a little slack for time zones; confirm no caller needs more).
2. server: check it in `dailyRouter`.
3. ui: cap `historyRange`.

## Tests first

- `server/tests/harden.input.test.ts`: "#160: stock figures far in the future are 400"
- a client test for the capped export range.

## Files likely touched

- `server/src/routes/daily.ts`, `shared/src/`, `client/src/lib/excel.ts`

## Docs to update

`docs/behaviour.md` (data model or stock).

## Manual check

Admin: enter figures for today + 7; export to Excel.

## Resolution

- `lastStockDate(today)` in shared (today + `DAYS_AHEAD` 7 + 2 days slack); `DAYS_AHEAD` moved there.
- The three stock writes in `daily.ts` answer 400 past it (clearing with null too); `historyRange` ignores later days.
- Stored and restored data is unchanged, so old backups load as before.
- Tests: `harden.input.test.ts` (two `#160`), new `client/src/lib/excel.test.ts`.
