# 179 — Restore of a backup with a repeated id answers 500

| Type | Severity | Area            | Size | Status | Depends on | Reported          |
| ---- | -------- | --------------- | ---- | ------ | ---------- | ----------------- |
| bug  | P2       | shared · server | S    | fixed  | –          | tester 2026-12-28 |

**Kickoff:** `Fix issue 179 (docs/issues/179-restore-duplicate-id-500.md) using the fix-issue skill.`

## Problem / request

A backup that lists an id twice (e.g. the same item) passes validation and fails on the database's
unique key: the admin sees a server error instead of "not a backup". Nothing is changed (rolled
back).

## Evidence

- `shared/src/schemas.ts:625` `backupSchema`: no uniqueness check.
- `server/src/routes/data.ts` `POST /restore` → `db.replace` → `fill` insert throws → 500.

## Expected

400, data unchanged (or repeated entries dropped).

## Plan

1. `shared/src/schemas.ts`: refuse (or de-duplicate) repeated ids in the transform; covers client
   and server.

## Tests first

- `server/tests/harden.backup.test.ts`: `it.fails('#179: …')`.

## Files likely touched

- `shared/src/schemas.ts`

## Docs to update

none

## Manual check

none

## Resolution

`backupSchema` refuses a file that lists an id (or a room number) twice in any list the database
keys, so Restore answers 400 "not a backup". Refused, not de-duplicated. Tests:
`shared/src/backup-ids.test.ts`, `harden.backup.test.ts` (the rollback test now also calls
`db.replace` directly, since the route no longer gets that far).
The #159 fixture in `harden.input.test.ts` reused one day-task id on two days (a key the database
refuses anyway): it now has two ids.
