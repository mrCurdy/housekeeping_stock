# 178 — Restore: one bad entry silently empties a whole section

| Type | Severity | Area            | Size | Status | Depends on | Reported          |
| ---- | -------- | --------------- | ---- | ------ | ---------- | ----------------- |
| bug  | P0       | shared · server | M    | fixed  | –          | tester 2026-12-28 |

**Kickoff:** `Fix issue 178 (docs/issues/178-restore-bad-entry-empties-section.md) using the fix-issue skill.`

## Problem / request

In a damaged or hand-edited backup, one bad entry makes Restore (admin) drop the whole section it is
in: all rooms, all cleanings, all room notes or all team day tasks. Restore answers 200, replaces
everything and says "restored". The confirmation leaves out counts of 0, so nothing warns the admin.

## Evidence

- `shared/src/schemas.ts:683-745`: `rooms`, `roomTypes`, `roomUnits`, `roomUnitGroups`,
  `roomStatuses`, `unitStatus`, `cleanings`, `roomNotes` are `z.array/record(...).catch([] | {})`
  around strict entries; `taskGroups` and `stockCards` likewise (l. 667, 670).
- `shared/src/schemas.ts:490-494`: team `days` and `schedule` use `.catch({})` (one date key like
  `2026-1-5` drops every day; a bad date drops a member's whole schedule); `lenientList` itself
  (l. 404) turns a non-list into `[]`, e.g. `team: {}` deletes every member and their PINs.
- A cleaning dated `1.2.2026`, a room without `id`, a note without `date`: 200, section empty.
- `client/src/pages/settings/DataCard.tsx` parses the file with the same schema and sends the result,
  so the client already sends the emptied lists.

## Expected

Either only the bad entry is dropped (like `lenientList` does for team members), or the file is
refused (client: "not a backup"; server 400) and nothing changes. Old backups without a section
still load.

## Plan

1. `shared/src/schemas.ts` (the one place that fixes both client and server): per-entry leniency for
   the lists and maps above; `.catch` only for a section that is absent. A section present with the
   wrong type should fail the parse.
2. `docs/behaviour.md` Restore bullet.

## Tests first

- `server/tests/harden.backup.test.ts`: the four `it.fails('#178: one bad entry (…)')` cases.

## Files likely touched

- `shared/src/schemas.ts`

## Docs to update

`docs/behaviour.md` (Data and backups).

## Manual check

Admin: restore a real backup: rooms, cleanings and the team board as before.

## Resolution

`backupSchema`/`teamSchema`: removed the section-level `.catch`; `.default` covers only an absent
section, so a damaged entry or wrong type refuses the file (400, client "not a backup").
Entries dropped alone as before: team and guide lists, now also unknown stock cards.
Same for one bad item multiplier, task `earlier` entry and a non-object `settings`.
Tests: the four `#178` cases in `harden.backup.test.ts` plus eight refusal cases.
`shared/src/team.test.ts` expected `days: 'junk'` to load as `{}` (the defect): now expects a failure.
Review fixes: the three points below; `harden.authz` now expects `[]` lists (not the defaults),
`auth.test.ts` and `team.levels.test.ts` expect a refusal where a damaged value was reset.

## Review

Blocking:

1. `team.dayTemplateOf` still emptied the whole map on one bad key or empty id.
2. A damaged `settings.rolePermissions` was reset to the defaults (can give back removed access).
3. A damaged `settings.teamLevels` was silently reset to the defaults.
