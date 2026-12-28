# 127 — Restoring a member as archived ends their sessions

| Type   | Severity | Area      | Size | Status | Depends on | Reported        |
| ------ | -------- | --------- | ---- | ------ | ---------- | --------------- |
| change | P2       | db · auth | S    | fixed  | –          | user 2026-12-28 |

**Kickoff:** `Fix issue 127 (docs/issues/127-restore-archived-member-sessions.md) using the fix-issue skill.`

## Problem / request

A restore that brings a member in as archived keeps their session rows, so unarchiving later revives the old login. User approved: end them, like archiving does.

## Evidence

- `server/src/db/sqlite/rows.ts` `deleteOrphanMemberAuth` only drops rows of missing members.

## Expected

- After a restore (and old-data import), members that are archived have no sessions. Their PIN stays.

## Plan

1. `sqlite-db`: also delete sessions of archived members, inside the restore transaction.

## Tests first

- `server/tests/harden.session.test.ts`: restore with the member archived → 401, unarchive → still 401, PIN login works.

## Files likely touched

see Plan

## Docs to update

`docs/behaviour.md` if it describes restore.

## Manual check

none

## Resolution

`deleteOrphanMemberAuth` (restore/import `fill()` and `init()`, so also on start) now deletes the
sessions of archived members; PINs stay. Test `#127` in `harden.session.test.ts`. Also README: a
login lasts at most a year (leftover of #126).
