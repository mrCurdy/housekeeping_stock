# 133 — The dev server serves JSON snapshots of a data folder inside `server/`

| Type | Severity | Area     | Size | Status | Depends on | Reported          |
| ---- | -------- | -------- | ---- | ------ | ---------- | ----------------- |
| bug  | P2       | ops · ui | S    | fixed  | –          | tester 2026-12-28 |

**Kickoff:** `Fix issue 133 (docs/issues/133-dev-server-serves-server-snapshots.md) using the fix-issue skill.`

## Problem / request

Follow-up to #128 (reviewer). `server.fs.allow` includes `node_modules`, whose workspace symlinks lead into `server/`, `client/` and `shared/`; `deny` only covers database extensions. With a data path inside `server/` (e.g. a relative `SQLITE_PATH=data/stock.db`), the daily `.json` snapshots are readable at `/@fs/<repo>/node_modules/@app/server/data/backups/`. Not the default layout; dev only.

## Evidence

- `client/vite.config.ts:26`: `allow: [path('.'), path('../shared'), path('../node_modules')]`; no rule for `.json`

## Expected

Neither snapshots nor `db.json` are served through any path, workspace symlinks included; client, `shared/` and package sources (also folders named `data`) keep loading.

## Plan

1. `client/vite.config.ts`: deny `**/node_modules/@app/server/**` (the client imports nothing from it), and the snapshot names (`db-????-??-??.json`, `db.json`) for the other paths.

## Tests first

- `client/src/harden.devserver.test.ts`: "#133: does not serve JSON snapshots of a data folder inside server/" (`it.fails` → `it`).

## Files likely touched

- `client/vite.config.ts`

## Docs to update

none.

## Manual check

`npm run dev`: the app loads.

## Resolution

`client/vite.config.ts` denies `db.json`, `db-YYYY-MM-DD*.json`, `pre-restore-*`/`pre-seed-*.json` (also added: #181 writes them) and `**/node_modules/@app/server/**`.
Test: `harden.devserver` #133 (now `it`, with those names).
