# 119 — deploy.sh checks the wrong variables for default PINs

| Type | Severity | Area | Size | Status | Depends on | Reported          |
| ---- | -------- | ---- | ---- | ------ | ---------- | ----------------- |
| bug  | P2       | ops  | S    | fixed  | –          | tester 2026-12-28 |

**Kickoff:** `Fix issue 119 (docs/issues/119-deploy-default-pin-warning.md) using the fix-issue skill.`

## Problem / request

The deploy warning about default PINs looks for `WORKER_PIN` (the old name) and never for
`RECEPTION_PIN`. A production install can start with reception 0000 without a deploy warning, a
correct `.env` with `HOUSEKEEPER_PIN` is warned about, and the message names the wrong defaults.

## Evidence

- `deploy.sh:44`: "PINs 1234/0000" (defaults are 1234 / 1111 / 0000)
- `deploy.sh:45`: greps only `^ADMIN_PIN=` and `^WORKER_PIN=`
- `deploy.sh:12`: the header example uses `WORKER_PIN`

## Expected

A warning unless `ADMIN_PIN`, `HOUSEKEEPER_PIN` (or `WORKER_PIN`) and `RECEPTION_PIN` are all set;
the message names 1234 / 1111 / 0000.

## Plan

1. `deploy.sh`: fix the three lines. Do not run it.

## Tests first

No test (shell script); check with `bash -n deploy.sh`.

## Files likely touched

- `deploy.sh`

## Docs to update

none

## Manual check

Next deploy: no false warning with all three PINs in `.env`.

## Resolution

`deploy.sh` warns unless ADMIN_PIN, HOUSEKEEPER_PIN (or WORKER_PIN) and RECEPTION_PIN are all set, names 1234/1111/0000, and its header example uses the new names. Checked with `bash -n` only; not run.
