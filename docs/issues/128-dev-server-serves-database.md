# 128 — The Vite dev server serves the database, snapshots and backups over `/@fs/`

| Type | Severity | Area     | Size | Status | Depends on | Reported          |
| ---- | -------- | -------- | ---- | ------ | ---------- | ----------------- |
| bug  | P1       | ops · ui | S    | fixed  | –          | tester 2026-12-28 |

**Kickoff:** `Fix issue 128 (docs/issues/128-dev-server-serves-database.md) using the fix-issue skill.`

## Problem / request

Vite's default `server.fs.allow` is the workspace root and its default `fs.deny` covers only `.env`,
certificates and `.git`. So the dev server answers `/@fs/<repo>/data/stock.db` with the live file:
all data, the PIN hashes and the session hashes (4-digit PINs are quick to brute-force offline).
`npm run dev` listens on localhost only, but `manual-test` `session.sh start --lan` (and any
`vite --host`) makes this reachable by everyone on the LAN, also with `--copy-dev` real data in use.
P1, not P0: development tooling only, and LAN exposure needs the flag. Production is not affected.

## Evidence

- `client/vite.config.ts:17`: `server` has no `fs` setting
- `.claude/skills/manual-test/session.sh:73`: `--lan` → `--host 0.0.0.0`
- `isFileLoadingAllowed(config, '<repo>/data/stock.db')` is `true`

## Expected

The dev server never serves `data/`, `backups/`, `.manual-test/` or database files; the client and
`shared/` sources keep loading.

## Plan

1. `client/vite.config.ts`: `server.fs.deny` (keep Vite's default entries, add `**/data/**`,
   `**/backups/**`, `**/.manual-test/**`, `**/*.db*`) or narrow `server.fs.allow` to `client/`,
   `shared/` and `node_modules/`. Check that a `client/src` path with a `data` folder stays allowed.

## Tests first

- `client/src/harden.devserver.test.ts`: "#128: does not serve the databases, snapshots or deploy
  backups" (`it.fails` → `it`).

## Resolution

`client/vite.config.ts`: `server.fs.allow` narrowed to `client/`, `shared/`, `node_modules/`;
`deny` keeps Vite's defaults and adds database extensions (covers paths through the node_modules
symlinks). Allow list chosen over `**/data/**`, which would also block source or package `data`
folders. Test `#128` flipped to `it`, with more allowed and denied paths. Production unchanged.
