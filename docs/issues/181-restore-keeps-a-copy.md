# 181 — Restore keeps no copy of the data it replaces

| Type | Severity | Area                 | Size | Status | Depends on | Reported        |
| ---- | -------- | -------------------- | ---- | ------ | ---------- | --------------- |
| bug  | P2       | db · server · client | S    | fixed  | –          | user 2026-12-28 |

## Problem / request

Restore replaces everything. The daily snapshot holds only the start of the day, so the day's later
changes are lost for good, and guide photos the restored backup doesn't list are deleted.

## Expected

- Restore first writes the current data to its own timestamped file in `backups/`, never
  overwriting the daily one; if that fails, the restore is refused.
- Old pre-restore files are cleaned up like daily ones (`BACKUP_DAYS`).
- The confirmation (en/et/ru) says guide photos added after that backup will be permanently deleted.

## Tests first

- `server/tests/restore-copy.test.ts`, `client/src/i18n/i18n.test.tsx`.

## Manual check

Admin: Restore a backup: the confirmation warns about guide photos; a `pre-restore-*.json` appears
in `data/backups/`.

## Resolution

`db.replace(data, { keepCopy: true })` (the Restore route) writes
`pre-restore-YYYY-MM-DD-<time>.json` (guide text included, photos not) before replacing; a write
error answers 500 and nothing changes. With `BACKUP_DAYS=0` the copy is still written and, like
all cleanup then, never deleted. The photo warning is shown for every backup.
