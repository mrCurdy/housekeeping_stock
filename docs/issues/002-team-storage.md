# 002 — Team storage: tables, Db methods, backups, /data for admins only

| Type    | Severity | Area | Size | Status | Depends on | Reported        |
| ------- | -------- | ---- | ---- | ------ | ---------- | --------------- |
| feature | P1       | db   | M    | fixed  | 001        | user 2026-12-02 |

**Kickoff:** `Fix issue 002 (docs/issues/002-team-storage.md) using the fix-issue skill.`

## Problem / request

Stage "Team" (personal housekeeper profiles, task game, planning board, schedule). Shared decisions for the whole stage are in `docs/issues/001-team-rules-and-types.md` → "Stage decisions"; read that section first. Store `TeamData` (from 001) in SQLite, carry it in backups/restore and the daily JSON
snapshot, and send it in `GET /data` only to sessions with the `team` permission.

## Evidence

- `server/src/db/sqlite/migrations.ts:159` last migration is 10 (`room_notes`): never edit it, add 11.
- `server/src/db/sqlite/rows.ts`: `DATA_TABLES`, `snapshot`/`fill`, `namedRepo`; `server/src/db/types.ts:202` `Db`.
- `server/src/db/sqlite/index.ts`: `write()` (one transaction + daily backup), `prune`.
- `server/src/routes/data.ts:11` `GET /data` (returns the whole dataset to every logged-in role).
- `shared/src/schemas.ts:287` `backupSchema`, `normalizeStockData`.

## Expected

- Migration 11 tables (no foreign keys; one `pos` for order):
  `team_members(id PK, name, archived INT 0/1, pos)`,
  `team_templates(id PK, title, description, minutes, points, special INT, pos)`,
  `team_day_tasks(id PK, date, template_id NULL, title, description, minutes, points, special INT, member_id NULL, done_at NULL, pos)` + index on `date`,
  `team_schedule(member_id, date, hours REAL, PRIMARY KEY(member_id, date))`.
- `StockData.team?: TeamData`; `snapshot()` fills it, `fill()`/restore writes it.
  **A backup without `team` (old files) leaves the stored team data untouched**; a backup with it replaces it.
  `backupSchema` accepts `team` leniently (`teamSchema` from 001); `normalizeStockData` runs `normalizeTeam`.
- `Db.team` repo (`server/src/db/sqlite/team.ts`), every change through `write()`:
  members (`addMember`, `patchMember`, `removeMember` → `'notEmpty'` when the member has any day task),
  templates (`add`, `patch`, `remove`, `order(ids)`), day tasks (`addDayTask(date, templateId, memberId?, index?)`
  copies the template's fields → `undefined` for a missing template; `moveDayTask(date, id, memberId|null, index?)`;
  `setDone(date, id, done)` sets/clears `done_at` (ISO now); `removeDayTask`), `setHours(memberId, date, hours)` (0 deletes).
  `index` = position among the target owner's tasks that day (member's list or the unassigned list); renumber `pos` of that day.
- `prune` also runs `pruneTeam` (cheap check, like the others).
- `GET /data`: `team` only when `can(req.role, 'team', req.settings)`; otherwise the key is absent.
  The server's daily JSON snapshot keeps everything.

## Plan

1. `sqlite-db` skill first. Migration 11 → row types + `DATA_TABLES` → `snapshot`/`fill` (respect "no team key = keep").
2. `Db.team` interface in `db/types.ts`, implementation in `db/sqlite/team.ts`, wired in `db/sqlite/index.ts`.
3. `backupSchema`/`normalizeStockData` in `shared/src/schemas.ts`; `types.ts` `team?`.
4. Strip in `routes/data.ts`. Routes for members/templates come in 003/004: none here.
5. Check `isEmpty()`/`hasData()` in `server/src/seed/index.ts`: team rows count as data.

## Tests first

- `server/tests/team.storage.test.ts` (driver level, pattern from `sqlite.test.ts`):
  "addDayTask copies the template, later template edit doesn't change it";
  "moveDayTask assigns, unassigns and reorders within the target list";
  "setDone sets and clears doneAt"; "setHours 0 deletes the row";
  "removeMember with day tasks → notEmpty"; "snapshot → fill round-trips team";
  "restore of a backup without team keeps the stored team"; "prune drops team days older than 400 days".
- `server/tests/team.data.test.ts`: "GET /data has team for admin, not for housekeeper or reception".

## Files likely touched

- `server/src/db/sqlite/{migrations,rows,index,team}.ts`, `server/src/db/types.ts`, `server/src/routes/data.ts`
- `shared/src/{types,schemas}.ts`, `server/src/seed/index.ts` (`hasData`)

## Docs to update

`sqlite-db` skill (schema table, migration 11, `team.ts` repo); `docs/structure.md` (`db/sqlite/team.ts`);
`docs/behaviour.md` Team section (storage, backup rule, `/data` only for `team`).

## Manual check

Nothing visible yet.

## Resolution

Fixed.

- Migration 11 (`team_members`, `team_templates`, `team_day_tasks` + index on `date`, `team_schedule`).
- `rows.ts`: row types, `toTeamMember`/`toTemplate`/`toDayTask`, `TEAM_TABLES` (in `DATA_TABLES`),
  `readTeam`/`writeTeam`; `snapshot()` always fills `team`; `fill()` touches the team tables only
  when `data.team` is set (old backup = keep).
- `Db.team` (`TeamRepo` in `db/types.ts`, `db/sqlite/team.ts`): `addMember`, `patchMember`, `removeMember`
  (`'notEmpty'` with day tasks; drops the member's schedule), `addTemplate`, `patchTemplate`,
  `removeTemplate`, `orderTemplates`, `addDayTask`, `moveDayTask`, `setDone`, `removeDayTask`, `setHours`.
  Template methods are named `addTemplate`/`patchTemplate`/`removeTemplate`/`orderTemplates` (one flat repo).
- `prune` → `pruneTeamRows`: cheap `SELECT 1 … LIMIT 1`, then SQL deletes with `pruneTeam`'s rule
  (date < today − 400) rather than calling `pruneTeam` on a read team.
- `backupSchema.team = teamSchema.optional().catch(undefined)`; `normalizeStockData` runs `normalizeTeam`.
- `GET /data` drops `team` unless `can(role, 'team', settings)`.
- `seed`: `hasData` counts members/templates/days; the seed replaces with `team: emptyTeam()` so
  `--force` also clears the old team (it is in the pre-seed backup).
- Tests: `server/tests/team.storage.test.ts` (10), `server/tests/team.data.test.ts` (1), both seen
  failing first (`db.team` undefined); `sqlite.test.ts` sample and `api.test.ts` "starts empty" now include `team`.
