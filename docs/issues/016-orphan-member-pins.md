# 016 — PINs of members that no longer exist stay "taken"

| Type | Severity | Area | Size | Status | Depends on | Reported                 |
| ---- | -------- | ---- | ---- | ------ | ---------- | ------------------------ |
| bug  | P2       | auth | S    | fixed  | 003        | fixer of 003, 2026-12-02 |

**Kickoff:** `Fix issue 016 (docs/issues/016-orphan-member-pins.md) using the fix-issue skill.`

## Problem / request

Stage "Team". `member_pins` lives in auth storage (not in backups). After a restore that replaces the team without a
member (or any path that drops a `team_members` row without its PIN), that member's PIN can no longer log in but still
blocks every new member or role from using it (400 `pinTakenBy: 'member'`), with no way to free it in the UI.

## Evidence

- `server/src/db/sqlite/auth.ts` member PIN methods, `assertPinFree` / `pinTakenBy` (issue 003, commit 9a62018).
- `server/src/db/sqlite/rows.ts` `fill()` replaces team tables on restore (issue 002).

## Expected

- PIN checks ignore `member_pins` rows whose member doesn't exist.
- Orphan `member_pins` rows (and their sessions) are deleted after a restore/fill that replaces the team, and on start.

## Plan

1. `sqlite-db` + `auth` skills. Clean up in the same transaction as `fill()` when `data.team` is set; ignore orphans in `pinTakenBy`.

## Tests first

- `server/tests/team.members.test.ts`: "after restoring a backup without member X, X's PIN is free for a new member".

## Files likely touched

- `server/src/db/sqlite/{auth,rows,index}.ts`, `server/tests/team.members.test.ts`

## Docs to update

`auth` skill (orphan PINs).

## Manual check

None (covered by the test).

## Resolution

`memberPins()` now inner-joins `team_members`, so orphan PINs are ignored by `pinTakenBy` and login. `deleteOrphanMemberAuth` (rows.ts) deletes orphan `member_pins` and their sessions in `fill()` when `data.team` is set, and in `init()` on start. Test added in `server/tests/team.members.test.ts` (failed first: 400 on reusing the PIN). `auth` skill updated.
