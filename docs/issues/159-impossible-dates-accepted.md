# 159 — A date that is not in the calendar is accepted

| Type | Severity | Area            | Size | Status | Depends on | Reported   |
| ---- | -------- | --------------- | ---- | ------ | ---------- | ---------- |
| bug  | P2       | shared · server | S    | fixed  | –          | tester H07 |

**Kickoff:** `Fix issue 159 (docs/issues/159-impossible-dates-accepted.md) using the fix-issue skill.`

## Problem / request

Any role that may write a dated value (a housekeeper or QR phone for counts and cleanings, the admin for the rest) can send a date such as `2026-11-31`, `2026-99-99` or `0000-00-00`. It is stored, and it can make stock totals wrong for everyone. The app's own date controls don't produce such dates, so it takes a hand-made request.

## Evidence

- `shared/src/schemas.ts:101`: `dateSchema` checks only the shape `\d{4}-\d{2}-\d{2}`; it is used by every body date and by `dateParam` (`server/src/lib/params.ts`).
- `PUT /api/counts/2026-11-31/:loc/:item` answers 200; after it (count 10 on 2026-11-20) `calculateTotal(item, '2026-12-01')` is 0 instead of 10: `shared/src/stock.ts` `calculateTotal` picks the impossible day as the latest count, `parseDateLocal` rolls it to a later day than the target and the loop never runs.
- `POST /api/rooms/:id/cleanings` with `{ date: '0000-00-00' }` answers 201.

## Expected

A date that doesn't round-trip through `formatDate(parseDateLocal(d))` (years below 1000 included) is 400 on every route.

## Plan

1. shared: refine `dateSchema` with the round-trip check.
2. Mind the backup: `teamSchema.days` is `z.record(dateSchema, …).catch({})`, so one stored impossible key would make a restore drop **all** team days. Keep restore tolerant (drop only the bad keys or entries), with a test.
3. Rows already stored with impossible dates: decide whether a restore drops them.

## Tests first

- `server/tests/harden.input.test.ts`: "#159: a date that is not in the calendar is 400"
- `server/tests/harden.input.test.ts`: "#159: an accepted count never makes a later total 0"

## Files likely touched

- `shared/src/schemas.ts`

## Docs to update

none.

## Manual check

Stock and Checklist: entering and saving for today and past days works as before.

## Resolution

- `dateSchema` now requires a day that exists (round-trip through `formatDate`), so every body and `:date` param answers 400.
- Backup and stored team data keep the shape-only `storedDate`, so one bad value never drops its neighbours (team days, cleanings, room notes).
- `normalizeStockData` drops counts, records and departures on impossible days (restore); other impossible dates are kept as they were.
- Rows already in the live DB stay until a backup is restored. Tests: the two `#159` tests plus a restore test in `harden.input.test.ts`.
