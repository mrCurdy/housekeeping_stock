# 125 — An explicit env PIN wins over another role\u2019s default

| Type | Severity | Area | Size | Status | Depends on | Reported |
| ---- | -------- | ---- | ---- | ------ | ---------- | -------- |
| change | P2 | auth | S | fixed | – | user 2026-12-28 |

**Kickoff:** `Fix issue 125 (docs/issues/125-env-pin-wins-over-default.md) using the fix-issue skill.`

## Problem / request

With only `HOUSEKEEPER_PIN=1234`, the admin takes the default 1234 and the housekeeper gets a spare, so whoever was told 1234 is admin. User approved: an explicit env PIN wins.

## Evidence

- `server/src/auth/pins.ts` `seedPins`: roles are seeded in `PIN_ROLES` order, defaults and env PINs alike.

## Expected

- At first start, explicitly set env PINs are assigned before any default; a role whose default is taken gets a spare PIN, logged.
- Two equal env PINs: as now. Existing hashes are never overwritten.

## Plan

1. server: seed env-configured roles first.

## Tests first

- `server/tests/auth.test.ts` "PIN seeding": `HOUSEKEEPER_PIN=1234` only → housekeeper 1234, admin a spare.

## Files likely touched

see Plan

## Docs to update

skill `auth` / `docs/behaviour.md` if they describe seeding.

## Manual check

none

## Resolution

`seedPins` seeds roles with an env PIN before the others; existing hashes are still skipped.
A spare also skips the default of a role not yet seeded, so with only `HOUSEKEEPER_PIN=1234`
reception keeps 0000 and the admin gets 1111 (not reception's documented default).
Test: `auth.test.ts` "PIN seeding". QR handling unchanged.
