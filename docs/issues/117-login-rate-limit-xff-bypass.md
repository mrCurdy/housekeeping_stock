# 117 — The PIN rate limit is bypassed with X-Forwarded-For when no proxy is in front

| Type | Severity | Area        | Size | Status | Depends on | Reported          |
| ---- | -------- | ----------- | ---- | ------ | ---------- | ----------------- |
| bug  | P0       | auth · ops  | S    | open   | –          | tester 2026-12-28 |

**Kickoff:** `Fix issue 117 (docs/issues/117-login-rate-limit-xff-bypass.md) using the fix-issue skill.`

## Problem / request

The 10-wrong-PINs limit is per `req.ip`, and the app always trusts one proxy hop. A client that
reaches the app directly (the compose default publishes the port on `0.0.0.0`) sends a new
`X-Forwarded-For` with each try and gets unlimited guesses. All 10 000 PINs, the admin's included,
can then be tried.

## Evidence

- `server/src/app.ts:34`: `app.set('trust proxy', 1)`, unconditionally
- `docker-compose.yml:15`: `'${APP_BIND:-0.0.0.0}:${APP_PORT:-3000}:3000'`
- `server/src/routes/auth.ts:33`: `loginLimit` uses the default key (`req.ip`); `POST /auth/link` shares it
- 11 wrong `POST /api/auth/login` with different `X-Forwarded-For` values: 11 × 401, never 429

## Expected

Without a configured proxy the header is ignored and the 11th wrong PIN is a 429. Behind a proxy
(Nginx Proxy Manager) the limit stays per real client address, not one bucket for the whole hotel.

## Plan

1. `server/src/config.ts`: an env setting for the number of trusted proxy hops, default 0 (`auth` skill).
2. `server/src/app.ts`: `trust proxy` from it.
3. `docker-compose.npm.yml` sets 1; `docker-compose.yml`, `.env.example` and README describe it.
   A proxy installation without the overlay must set it, or everyone shares one limit.
4. Consider also a global cap on wrong PINs (the per-address limit allows ~960 a day per address).

## Tests first

- `server/tests/harden.login.test.ts`: "#117: a client without a proxy cannot reset the limit with
  X-Forwarded-For" (`it.fails` → `it`). The test "behind one proxy …" then needs the new setting = 1.

## Files likely touched

- `server/src/config.ts`, `server/src/app.ts`, `docker-compose.npm.yml`, `docker-compose.yml`, `.env.example`, `README.md`

## Docs to update

`docs/behaviour.md` (Known weak spots / login) · skill `auth`.

## Manual check

After deploy behind NPM: 10 wrong PINs on one phone lock only that phone's address.

## Resolution

_(filled by the fixer: what changed, tests added, decisions that differ from the plan)_
