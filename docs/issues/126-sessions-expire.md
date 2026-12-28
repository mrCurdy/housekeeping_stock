# 126 — Sessions expire on the server after one year

| Type | Severity | Area | Size | Status | Depends on | Reported |
| ---- | -------- | ---- | ---- | ------ | ---------- | -------- |
| change | P2 | auth · db | S | fixed | – | user 2026-12-28 |

**Kickoff:** `Fix issue 126 (docs/issues/126-sessions-expire.md) using the fix-issue skill.`

## Problem / request

Sessions never expire on the server: a copied cookie works forever. User approved: expire after one year, like the cookie.

## Evidence

- `server/src/db/sqlite/auth.ts` `session` ignores `created_at`; `auth/sessions.ts` `MAX_AGE_MS`.

## Expected

- A session older than 365 days (from `created_at`) answers 401 and its row is removed (at lookup or at start-up). Applies to role, member and QR sessions.
- The QR link itself does not expire.

## Plan

1. `sqlite-db` + `auth`: check the age in the repo/guard; no edit of applied migrations (`created_at` already exists).

## Tests first

- server: an old `created_at` → 401, a 364-day one works.

## Files likely touched

see Plan

## Docs to update

`docs/behaviour.md` (auth), skill `auth`.

## Manual check

none

## Resolution

`db.auth.session` deletes a session whose `created_at` is older than `MAX_AGE_MS` (365 days, now shared with the
cookie) before reading it, so it answers 401. Role, member and QR sessions; `qr_links` is untouched.
Tests: `server/tests/sessions.expiry.test.ts` (uses `better-sqlite3`: mixing it with `node:sqlite` on one file breaks WAL).
