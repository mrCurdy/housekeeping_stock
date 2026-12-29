# 174 — Restore inserts multipliers for groups that do not exist

| Type | Severity | Area | Size | Status | Depends on | Reported         |
| ---- | -------- | ---- | ---- | ------ | ---------- | ---------------- |
| bug  | P2       | db   | S    | fixed  | –          | agent 2026-12-28 |

**Kickoff:** `Fix issue 174 (docs/issues/174-restore-unknown-group-multiplier.md) using the fix-issue skill.`

## Problem / request

Follow-up of #161. A backup (restore or import) with an item multiplier for a group that is not in it stores the row; it is sent to every client and kept in later backups.

## Evidence

- `server/src/db/sqlite/rows.ts` `fill`: inserts every key of `item.multipliers`.

## Expected

Such multipliers are dropped on restore/import; those of known groups are kept.

## Plan

1. db: in `fill`, skip group ids that are not in `data.groups`.

## Tests first

- `server/tests/harden.input.test.ts`: "#174: a restore drops multipliers for groups that do not exist"

## Manual check

Admin: restore a real backup; items per departure are unchanged.

## Resolution

`fill` inserts a multiplier only when `data.groups` has the group (restore, import). Rows already in the database go at the next restore. Test as above.
