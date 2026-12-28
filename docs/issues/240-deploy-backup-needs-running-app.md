# 240 — deploy.sh backs up only through a running app: skipped when stopped, blocks the deploy when crash-looping

| Type | Severity | Area | Size | Status | Depends on | Reported          |
| ---- | -------- | ---- | ---- | ------ | ---------- | ----------------- |
| bug  | P2       | ops  | S    | fixed  | –          | tester 2026-12-28 |

**Kickoff:** `Fix issue 240 (docs/issues/240-deploy-backup-needs-running-app.md) using the fix-issue skill.`

## Problem / request

The pre-deploy copy of `stock.db` runs inside the app container. If the app is stopped (`docker compose
stop`/`down`, a failed earlier start), `deploy.sh` says "App not running: skipping the database backup"
and builds and starts the new version with no copy, although the `app-data` volume holds the hotel's
data. If the app is crash-looping, `compose exec` cannot run, so the script dies and a fixed version
can't be deployed with it; stopping the app first leads to the skipped backup.

## Evidence

Not run (the ticket forbids docker and `deploy.sh`); read from the script.

- `deploy.sh:64`: the backup only when `compose ps -q app` returns a container in state Running
- `deploy.sh:69-73`: `compose exec` … `|| die "database backup failed; nothing was changed"`
- `deploy.sh:79`: otherwise the backup is skipped and the deploy goes on
- Docker keeps a restarting container's state `Running: true` (from Docker's state model, not checked here)

## Expected

Whenever the volume holds a `stock.db`, a copy lands in `backups/` before the new version starts,
whether the app runs, is stopped or is restarting (e.g. a one-off `compose run --rm` of the current
image that does the SQLite online backup). Only a first install (no database) skips it.

## Plan

1. `deploy.sh`: when `exec` isn't possible, back up with `compose run --rm --no-deps -T app node -e …`
   before the build; die if a database exists and can't be copied.
2. `README.md` "Deploying": say when a copy is made.

## Tests first

No test harness for the script. Check with a stub `docker` on PATH in a temp copy of the checkout, or
by hand on a test machine.

## Files likely touched

- `deploy.sh`, `README.md`

## Docs to update

none besides `README.md`.

## Manual check

On a test machine: `docker compose stop`, then `./deploy.sh --no-pull` leaves a file in `backups/`.

## Resolution

`deploy.sh` backs up with `compose exec` while the app runs, else (stopped, restarting, exec failed)
with `compose run --rm --no-deps` of the current image; the copy is streamed to stdout, so no `compose cp`.
Skipped only when there is no database file; a failed or empty copy stops the deploy. Without an image
it builds first. No script test (no docker here): `bash -n`, and the backup JS run against a temp database.
