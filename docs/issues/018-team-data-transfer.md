# 018 — Team data transfer: recent window in /data, full backup, light My day

| Type   | Severity | Area             | Size | Status | Depends on | Reported        |
| ------ | -------- | ---------------- | ---- | ------ | ---------- | --------------- |
| change | P1       | server · db · ui | M    | fixed  | 010        | user 2026-12-02 |

**Kickoff:** `Fix issue 018 (docs/issues/018-team-data-transfer.md) using the fix-issue skill.`

## Problem / request

Stage "Team". Shared decisions: `docs/issues/001-team-rules-and-types.md` → "Stage decisions".

Every page polls `GET /data` every 15 s (`client/src/context/StockContext.tsx:61`). Unchanged answers are a 0-byte 304
(Express weak ETag), but on a working day the team data changes almost every poll, and the admin's `/data` carries the
**whole** team history (kept `TEAM_HISTORY_DAYS` = 400 days): ~2 MB with 3 members × 8 tasks/day, re-downloaded in full.
`GET /me/day` and `PUT /me/tasks/:id/done` read the whole dataset (`db.snapshot()`, `server/src/routes/me.ts:32`) for one member's day.
User decision (2026-12-02): do this before the planning board (008); compression is done in Nginx, not in the app.

## Evidence

- `server/src/routes/data.ts:13` `db.snapshot()` then strips `team` for non-`team` sessions.
- `client/src/pages/settings/DataCard.tsx:43` **Backup = `JSON.stringify(rawData)`** — the polled `/data`. So a windowed
  `/data` must not be what the backup saves, or backups lose old team history and a restore (which replaces team tables
  when `team` is present, issue 002) would wipe it.
- `client/src/context/DateContext.tsx:31` `minDate` = today − `HISTORY_DAYS` (30): the board can't open older days.
- `shared/src/team.ts` `monthScore` needs only the current month's days.

## Expected

- `GET /data` (polling): `team.days` only from `teamFrom = today − HISTORY_DAYS − 2` on (future days all); `members`,
  `templates`, `schedule` in full (small). Driver: `snapshot({ teamFrom })` reads only those `team_day_tasks` rows (SQL `date >= ?`).
- `GET /data?full=1`: everything, as today (still only with `team` for the team part). The **Backup** button fetches it
  instead of saving `rawData` (show the existing toast if it fails). Restore unchanged.
- `/me/day` and `PUT /me/tasks/:id/done`: targeted `db.team` reads (that member's tasks for today, their done tasks and
  schedule for the current month, settings) — no `snapshot()`.
- Client optimistic edits keep working on the windowed `team` (they only touch days inside it).
- README deploy section: a short "Compression" note for Nginx Proxy Manager (proxy host → Advanced:
  `gzip on; gzip_types application/json text/css application/javascript image/svg+xml; gzip_min_length 1024;`).

## Plan

1. `sqlite-db` skill: `snapshot(opts?)` with `teamFrom`; team repo reads `memberDayTasks(date, memberId)`, `memberMonth(memberId, month)`.
2. `routes/data.ts` (`full` query flag), `routes/me.ts` (targeted reads).
3. `DataCard.tsx` backup → `api.get('/data?full=1')`.
4. README note; docs.

## Tests first

- `server/tests/team.data.test.ts`: "admin /data has no team days older than teamFrom; ?full=1 has them";
  "housekeeper /data?full=1 still has no team".
- `server/tests/team.me.test.ts`: existing tests keep passing; add "a member's day ignores 400-day-old tasks" (seed old rows directly).
- `client/src/pages/Settings.test.tsx`: "Backup downloads /data?full=1".

## Files likely touched

- `server/src/db/sqlite/{rows,team,index}.ts`, `server/src/db/types.ts`, `server/src/routes/{data,me}.ts`,
  `client/src/pages/settings/DataCard.tsx`, `README.md`, tests

## Docs to update

`docs/behaviour.md` Team (window rule, backup uses full), `docs/structure.md` routes (`/data?full=1`), `sqlite-db` skill (snapshot option).

## Manual check

Settings → Backup still downloads a file with older team days (after 013's seed). User: add the gzip lines in NPM and check
in the browser's Network tab that `/api/data` shows `content-encoding: gzip`.

## Resolution

- `db.snapshot({ teamFrom })`: `readTeam` reads only `team_day_tasks` with `date >= teamFrom`; members,
  library and schedule stay complete. `GET /data` passes `teamFrom = today − HISTORY_DAYS − 2`;
  `?full=1` passes nothing (the `team` permission rule is unchanged).
- `TeamRepo.memberDayTasks(date, memberId)` and `memberMonth(memberId, 'YYYY-MM')` (done tasks +
  schedule of the month, as a small `TeamData` for `monthScore`); `routes/me.ts` uses them and
  `team.member()`, no `snapshot()`. Response shape unchanged.
- Settings → Backup fetches `/data?full=1` (button shows loading); a failure shows the existing
  `common.loadFailed` toast with the API message. No new text.
- README "Compression" note for NPM; behaviour/structure/sqlite-db skill updated.
- Tests: `team.data.test.ts` (window vs `?full=1`, housekeeper `?full=1` has no team),
  `team.me.test.ts` (400-day-old done task + schedule ignored, `db.snapshot` never called),
  `Settings.test.tsx` (Backup downloads `/data?full=1`; failure → toast, no download). All failed
  first. The older Backup tests' fake API now also answers `/data?full=1`.
