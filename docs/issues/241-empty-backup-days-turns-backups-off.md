# 241 — An empty BACKUP_DAYS silently turns the daily backups off

| Type | Severity | Area         | Size | Status | Depends on | Reported          |
| ---- | -------- | ------------ | ---- | ------ | ---------- | ----------------- |
| bug  | P2       | server · ops | S    | fixed  | –          | tester 2026-12-28 |

**Kickoff:** `Fix issue 241 (docs/issues/241-empty-backup-days-turns-backups-off.md) using the fix-issue skill.`

## Problem / request

`BACKUP_DAYS=` (empty) in the environment or `.env` is read as `0`, which means "no daily JSON copies",
with no warning. Elsewhere in the config an empty variable means unset (PINs, `TRUST_PROXY_HOPS`).
It affects `npm start`; docker compose substitutes 30 itself.

## Evidence

- `server/src/config.ts:19`: `z.coerce.number().int().min(0).default(30)`, `Number('') === 0`
- `loadConfig({ BACKUP_DAYS: '' }).BACKUP_DAYS` is `0`

## Expected

Empty means unset: 30. `BACKUP_DAYS=0` still turns the copies off.

## Plan

1. `server/src/config.ts`: the same `z.preprocess` ('' → undefined) as `TRUST_PROXY_HOPS`.

## Tests first

- `server/tests/harden.config.test.ts`: "#241: an empty BACKUP_DAYS means unset" (`it.fails` → `it`)

## Files likely touched

- `server/src/config.ts`

## Docs to update

none.

## Manual check

none.

## Resolution

`BACKUP_DAYS` uses the same `z.preprocess` (empty → unset, 30) as `TRUST_PROXY_HOPS`; `0` still turns copies off.
Test: the H20 repro `#241` in `harden.config.test.ts`, now `it`.
