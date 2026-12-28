# 118 — Simultaneous PIN changes give two roles or members the same PIN

| Type | Severity | Area | Size | Status | Depends on | Reported          |
| ---- | -------- | ---- | ---- | ------ | ---------- | ----------------- |
| bug  | P2       | auth | S    | fixed  | –          | tester 2026-12-28 |

**Kickoff:** `Fix issue 118 (docs/issues/118-pin-uniqueness-race.md) using the fix-issue skill.`

## Problem / request

The "all PINs differ" check and the write are separated by async scrypt work. Two requests at the
same time (double submit, two admins) both pass the check. A login with the shared PIN then always
opens the first match, so the second role or member gets someone else's session.

## Evidence

- `server/src/routes/auth.ts:92`: `assertPinFree` → `await hashPin` → `setPinHash`
- `server/src/routes/team.ts:72` (`POST /team/members`) and `:97` (`PUT /team/members/:id/pin`): same
- Two parallel `POST /api/team/members` with PIN 7777: 201 and 201

## Expected

One request succeeds, the other gets 400 with `details.pinTakenBy`.

## Plan

1. `server/src/auth/pins.ts`: run check + hash + write of every PIN change through one in-process
   queue (one server process owns the database) (`auth` skill).
2. Use it in the three routes.

## Tests first

- `server/tests/harden.login.test.ts`: "#118: two roles cannot take the same PIN at the same time",
  "#118: two members cannot be created with the same PIN at the same time" (`it.fails` → `it`)

## Files likely touched

- `server/src/auth/pins.ts`, `server/src/routes/auth.ts`, `server/src/routes/team.ts`

## Docs to update

skill `auth`.

## Manual check

none

## Resolution

`auth/pins.ts` `claimPin` runs check + hash + write through one in-process queue; the role PIN,
new member and member PIN routes use it (`assertPinFree` is now private to it).
Tests: the two `#118` tests in `harden.login.test.ts` (`it.fails` → `it`), plus one for a role and a
member at the same time.
