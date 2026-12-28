# 161 — An item multiplier for a group that does not exist is stored

| Type | Severity | Area | Size | Status | Depends on | Reported   |
| ---- | -------- | ---- | ---- | ------ | ---------- | ---------- |
| bug  | P2       | db   | S    | open   | –          | tester H07 |

**Kickoff:** `Fix issue 161 (docs/issues/161-multiplier-unknown-group.md) using the fix-issue skill.`

## Problem / request

`PATCH /api/items/:id` (admin) accepts any key in `multipliers`. A key that is no group (a stale tab saving after the group was deleted, or a hand-made request) is stored, sent to every client and kept in backups; nothing ever removes it.

## Evidence

- `server/src/db/sqlite/items.ts` `update`: inserts into `multipliers` without checking the group exists.
- `PATCH /api/items/:id { multipliers: { nope: 5 } }` → 200 and `multipliers: { nope: 5 }` in `GET /api/data`.
- Compare `departures.set` and `counts.set`, which answer 404 for an unknown id.

## Expected

Unknown group ids are not stored (ignored or 404, the fixer's choice); known ones are saved as before.

## Plan

1. db: in `items.update` skip ids with no row in `groups` (deleting still works). `sqlite-db` skill.

## Tests first

- `server/tests/harden.input.test.ts`: "#161: a multiplier for a group that does not exist is not stored"

## Files likely touched

- `server/src/db/sqlite/items.ts`

## Docs to update

none.

## Manual check

Stock: set and clear items per departure in a group's dialog.

## Resolution

_(filled by the fixer)_
