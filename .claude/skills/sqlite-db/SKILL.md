---
name: sqlite-db
description: Change Fomka's SQLite storage (server/src/db/sqlite/) — add a table or column (migration), a repo method, or change how StockData maps to rows. Use whenever a change touches the database schema, server/src/db/types.ts or the sqlite driver.
---

# SQLite storage

Files: `server/src/db/types.ts` (the `Db` interface, the only thing routes see),
`server/src/db/sqlite/migrations.ts` (schema), `server/src/db/sqlite/index.ts` (connection, `write()`,
`init`, backups, pruning), `server/src/db/sqlite/rows.ts` (row types, `DATA_TABLES`, `snapshot`/`fill`
and shared helpers in `createRows`, `namedRepo`), one repo file per area (`items.ts`, `records.ts`,
`counts.ts`, `tasks.ts`, `checklist.ts`, `settings.ts`, `rooms.ts`, `team.ts`, `guides.ts`, `auth.ts`),
`server/tests/sqlite.test.ts` (driver tests; `api.test.ts` is the regression suite through the API).
Guide storage tests are in `server/tests/guides.db.test.ts`. `api.test.ts` uses one DB for the whole
file: a new test there creates its own records, since earlier tests' data is still present.

## Schema (migrations 1–24; 6 renamed the `worker` PIN and sessions to `housekeeper`; 7 added `names`; 8 added unit groups; 9 turned QR `counter` sessions into `housekeeper`; 10 added `room_notes`; 11 added the `team_*` tables; 12 added `member_pins` and `sessions.member_id`; 13 added `team_members.salute`; 14 added `team_members.look`; 15 added `single` to `team_templates` and `team_day_tasks`; 16 added `kind` to both, `team_day_tasks.room_id` and inserted the built-in `tpl-general-cleaning` template; 17 added `team_plans` and `team_days_filled`; 18 dropped them (#048); 19–23 added `color`, `titles`/`descriptions`, `every_days` on templates and `color` on members, Day templates; 24 added the guide tables and `team_templates.guide_topic_id`)

| table                          | columns                                                                                                                        | notes                                                                                                                                                                                                                                                                                                                                                                               |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `items`                        | `id, name, pos, names`                                                                                                         | `pos` = display order; `names` (migration 7, also on `room_types`, `room_units`, `room_statuses`) = the per-language versions as JSON, NULL = none (`LOCALIZED_TABLES`, `toLocalized`, `namesJson`); renames go through `renameIn`                                                                                                                                                  |
| `multipliers`                  | `item_id, group_id, qty`                                                                                                       | PK (item, group); only qty > 0 stored                                                                                                                                                                                                                                                                                                                                               |
| `records`                      | `item_id, date, c, i, m, mc`                                                                                                   | NULL = not entered; no all-NULL rows                                                                                                                                                                                                                                                                                                                                                |
| `groups`                       | `id, name, pos`                                                                                                                |                                                                                                                                                                                                                                                                                                                                                                                     |
| `departures`                   | `group_id, date, d`                                                                                                            | no 0 rows                                                                                                                                                                                                                                                                                                                                                                           |
| `locations`                    | `id, name, pos`                                                                                                                |                                                                                                                                                                                                                                                                                                                                                                                     |
| `counts`                       | `date, location_id, item_id, value`                                                                                            | `location_id` may be a removed room; index `idx_counts_item(item_id)`                                                                                                                                                                                                                                                                                                               |
| `tasks`                        | `id, name, description, added, removed, earlier_json, group_id, pos`                                                           | `earlier` as JSON text; `group_id` (migration 4) = its `task_groups` row                                                                                                                                                                                                                                                                                                            |
| `task_groups`                  | `id, name, pos`                                                                                                                | checklist group cards (migration 4); never empty (`writeTaskGroups` puts back `default`), so `isEmpty()` skips it                                                                                                                                                                                                                                                                   |
| `checks`                       | `date, task_id, at`                                                                                                            | `at` = ISO time ticked                                                                                                                                                                                                                                                                                                                                                              |
| `notes`                        | `date, text`                                                                                                                   | no blank notes                                                                                                                                                                                                                                                                                                                                                                      |
| `stock_cards`                  | `id, pos`                                                                                                                      | the Stock page's card order (migration 2); empty = default                                                                                                                                                                                                                                                                                                                          |
| `settings`                     | `key, value`                                                                                                                   | `StockData.settings` (migration 3); a missing row = the default; a new setting needs no migration, only `writeSetting` in `fill()` (a number setting also goes in `NUMBER_SETTINGS`, an object one (`rolePermissions`) in `JSON_SETTINGS`)                                                                                                                                          |
| `rooms`                        | `id, number, type_id, note`                                                                                                    | room cards (migration 5); `number` UNIQUE (the repo returns `'duplicate'`); NULL type/note = none                                                                                                                                                                                                                                                                                   |
| `room_types`, `room_units`     | `id, name, pos` (+ `group_id` on units)                                                                                        | master lists (`orderedRepo` in `rooms.ts`: `namedRepo` + `reorder`); `room_units.group_id` (migration 8) = its `room_unit_groups` row, read with `readUnits`; `createRoomUnits` has its own `create(name, group?)` and `reorder(ids, move?)`                                                                                                                                        |
| `room_unit_groups`             | `id, name, pos, names`                                                                                                         | unit groups (migration 8, which put every existing unit into one group `units`, name '', only if units existed); delete refused while units are in it (`'notEmpty'`)                                                                                                                                                                                                                |
| `room_statuses`                | `id, name, color, pos`                                                                                                         | empty = `DEFAULT_ROOM_STATUSES`; every change rewrites the whole list (`readRoomStatuses`), so the defaults get stored                                                                                                                                                                                                                                                              |
| `unit_status`                  | `room_id, unit_id, status_id, by, at, note`                                                                                    | PK (room, unit); the current status only; no row = the first status                                                                                                                                                                                                                                                                                                                 |
| `cleanings`                    | `room_id, date, by, at`                                                                                                        | newest first = `CLEANING_ORDER` (date, then rowid); index `cleanings_room(room_id, date)`; `fill` inserts oldest first; `at` (ISO) isn't in `StockData` (`''` after fill)                                                                                                                                                                                                           |
| `room_notes`                   | `id, room_id, date, by, text, at`                                                                                              | notes left with a cleaning (`addCleaning` inserts one with a `note`); newest first = `ROOM_NOTE_ORDER` (as `CLEANING_ORDER`); index `room_notes_room(room_id, date)`; **never pruned**; `fill` inserts oldest first; `at` isn't in `StockData`; `editNote`/`deleteNote`                                                                                                             |
| `team_members`                 | `id, name, archived, salute, look, pos`                                                                                        | Team profiles (migration 11); `archived` INT 0/1; `salute` (migration 13) = the member's fireworks as JSON (`saluteJson`/`normalizeSalute`), NULL = defaults; `look` (migration 14) = the member's own app colours JSON (`lookJson`/`normalizeLook`), NULL = defaults                                                                                                               |
| `team_templates`               | `id, title, description, minutes, points, special, single, kind, pos, color, titles, descriptions, every_days, guide_topic_id` | the task library; `special`, `single` INT 0/1; `kind` 'cleaning' = the built-in (never deleted: `'builtIn'`; `isEmpty` ignores it); `guide_topic_id` = linked guide topic (no FK; readers treat a missing topic as no link)                                                                                                                                                         |
| `team_day_tasks`               | `id, date, template_id, title, description, minutes, points, special, single, kind, room_id, member_id, done_at, pos`          | copies of templates (a template edit/removal never touches them); `room_id` = a cleaning task's room (no FK); `setDone` of a cleaning task inserts/deletes its `cleanings` row (`at` = `done_at`); `pos` numbered per day (`DAY_TASK_ORDER`), renumbered by `place()` in `team.ts`; NULL member = the day pool; index on `date`; pruned after `TEAM_HISTORY_DAYS` (`pruneTeamRows`) |
| `team_schedule`                | `member_id, date, hours`                                                                                                       | PK (member, date); no 0 rows (`setHours(…, 0)` deletes); pruned like day tasks                                                                                                                                                                                                                                                                                                      |
| `guides`, `guide_topics`       | `guides(id, title, titles, pos)`, `guide_topics(id, guide_id, title, titles, text, texts, photos, checklist, revised_at, pos)` | guide text only; `photos`/`checklist` JSON; `pos` of topics is per guide; `GUIDE_TABLES` like `TEAM_TABLES` (fill leaves them alone without `data.guides`; then `cleanupGuideImages` + orphan reads)                                                                                                                                                                                |
| `guide_images`                 | `id, mime, w, h, data BLOB, thumb BLOB, created_at`                                                                            | photo bytes stay in the DB file, never in backups/restores; deleted when a change drops them (same transaction); a never-attached upload survives an hour (`cleanupGuideImages(before)`)                                                                                                                                                                                            |
| `guide_reads`                  | `member_id, topic_id, read_at`                                                                                                 | PK (member, topic); read marks per member; not in backups; removing a member drops them                                                                                                                                                                                                                                                                                             |
| `pins`, `sessions`, `qr_links` | `pins(role, hash)`, `sessions(token_hash, role, link_id, created_at)`, `qr_links(id, token_hash UNIQUE, created_at)`           | not part of `StockData` / backups; written without `write()`; `sessions.link_id` = the QR link a (housekeeper) session came from; `member_pins(member_id PK, hash)` + `sessions.member_id` (migration 12) = personal member PINs and the member a session belongs to (`session()` joins `team_members`: archived/deleted → null)                                                    |

There are **no foreign keys**, on purpose: a restored backup may hold counts of removed rooms or
ticks of old tasks. Deletes clean up dependent rows by hand (`items.delete`, the `groups` repo's
`onDelete`). `DATA_TABLES` lists the dataset tables; `fill()` and `isEmpty()` use it, so a new
dataset table must be added there. The `team_*` tables are `TEAM_TABLES` and `guides`/`guide_topics`
are `GUIDE_TABLES` (all part of `DATA_TABLES`):
`fill()` clears and rewrites them only when `data.team` / `data.guides` is set, so restoring an old
backup without `team` (or without `guides`) keeps the stored team (or guides). `guide_images` and
`guide_reads` are not in it: images/read marks are never restored. Guide read marks and task links go
through `db.guides.reads/setRead/hasTopic/revisions` and `db.team.templateLinks`;
`patchTemplate`/`addTemplate` store `team_templates.guide_topic_id`.

## Adding a migration

Append `{ id: <next>, name, sql }` to `migrations`. Never edit an applied one. Each migration runs
in a transaction and is recorded in `_migrations`. For a new column use `ALTER TABLE … ADD COLUMN`
with a default, then update the row interface, `snapshot()` and `fill()`.
A migration, restore or prune never touches the `qr_links` rows (the printed QR code must keep working).

## Row mapping

- Names in several languages: `name` is the base name and is never rewritten by a language rename;
  `namedRepo.rename(id, name, lang?)` and the item/status updates apply `renameIn` and write both
  columns. A new localized list goes in `LOCALIZED_TABLES` (read with `readNamed`, written by `fill`).

- Row interfaces (`RecordRow`, `TaskRow`…, in `rows.ts`) are snake_case as stored; map them to the shared types
  in the driver (`toTask`, `taskParams`). Missing optional fields are `NULL` in SQL and absent
  (never `null`) in `StockData`: use `cleanRecord` for records, `...(x && { x })` for tasks.
- `snapshot(opts?)` builds the whole `StockData` (ordered by `pos`; maps in insertion order). `{ teamFrom }` reads only `team_day_tasks` rows with `date >= teamFrom` (the polled `/data`); without it everything (backups, `?full=1`).
- Targeted team reads for one member: `team.memberDayTasks(date, memberId)`, `team.memberMonth(memberId, 'YYYY-MM')` (done tasks + schedule only; `/me/day` adds today's tasks to it for `dayScore`).
- `fill(data)` deletes all dataset tables and inserts `data`. `replace()` runs it through
  `normalizeStockData`; the first-start import of `data/db.json` runs it through `backupSchema`.

## Transactions and side effects

Every change goes through `write(fn)`:

1. the daily backup (`data/backups/db-YYYY-MM-DD.json`, i.e. `backups/` next to the DB file; the start-of-day `snapshot()` in the
   Backup/Restore format; pruned after `BACKUP_DAYS`; failures are only logged);
2. `fn` and `prune()` in one `sql.transaction`.

## Pruning

`prune()` runs on start (after a `db.json` import), and inside every `write()` (so also after
`replace()`, i.e. a Restore: an old backup is accepted whole, then pruned). The clock is the
`today` option of `createSqliteDb` (default `formatDate(todayLocal())`); tests pass their own.

- Checklist ticks, notes and task history older than `CHECKLIST_DAYS`: SQL deletes plus `pruneTasks`.
- Room cleanings (`pruneCleaningRows`): before today − `HISTORY_DAYS`, except each room's latest.
  Cheap check `GROUP BY room_id HAVING MIN(date) < ? AND COUNT(*) > 1`; on a hit `pruneCleanings`
  runs on the rows (with their `rowid`) and the dropped rowids are deleted.
- Stock (`pruneStockRows`): `keepFrom = today − HISTORY_DAYS − 2`, K = the day before. A cheap
  `SELECT 1 … WHERE date < K LIMIT 1` on `records`/`departures`/`counts` first; only on a hit it
  runs `pruneStock` on `snapshot()`, deletes `date ≤ K` from those tables and inserts the
  carried-over `m` rows at K. Totals never change, since a count closes the past.

better-sqlite3 is synchronous; repo methods are `async` only to fit the `Db` interface.

## Adding a repo method

1. Add it to the interface in `db/types.ts` (return `null`/`false` for a missing row; the route
   turns that into a 404 with `found()`).
2. Implement it in the area's file (`sqlite/items.ts`, `tasks.ts`…; a new area = a new
   `createX(ctx: Ctx)` file, wired into the object `createSqliteDb` returns in `index.ts`) inside
   `write(() => …)` for changes, plain `get`/`all` from `ctx` for reads. Helpers shared by several
   areas or by `snapshot`/`fill` go in `createRows` (`rows.ts`).
   Reuse the pure rules from `@app/shared` (`editTask`, `removeTaskFrom`, `cleanRecord`…) instead of
   re-implementing them in SQL.
3. Test it through the API in a new `server/tests/<feature>.test.ts` (setup: `tests/helpers.ts`),
   and in `sqlite.test.ts` if it's about storage itself.
