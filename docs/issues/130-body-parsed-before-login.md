# 130 — Requests without a session get up to 20 MB of JSON parsed

| Type | Severity | Area          | Size | Status | Depends on | Reported          |
| ---- | -------- | ------------- | ---- | ------ | ---------- | ----------------- |
| bug  | P2       | server · auth | S    | fixed  | –          | tester 2026-12-28 |

**Kickoff:** `Fix issue 130 (docs/issues/130-body-parsed-before-login.md) using the fix-issue skill.`

## Problem / request

The 20 MB JSON parser runs for every request before the session is read. Anyone who can reach the server, without a PIN, can make it buffer and parse 20 MB per request (on any path, also unknown ones), which blocks the single Node process and uses much memory.

## Evidence

- `server/src/app.ts:54`: `express.json({ limit: '20mb' })` is mounted before `session` / `requireAuth`
- An anonymous 2 MB broken body answers 400 "Invalid JSON body": it was read and parsed

## Expected

Without a session only a small body (e.g. 10 kB, enough for `/auth/login` and `/auth/link`) is read; more → 413 or 401. Signed-in admin restore (20 MB) and guide photo upload keep working.

## Plan

1. `app.ts`: a small global limit; the large parser only on `/api/restore` and `/api/guide-images`, after the session and permission checks (or chosen by `req.role` after `session`). The long-printed QR code (`<origin>/?key=`, possibly `http://host:3000`) must keep working: no forced https, no change of host, port or link format.

## Tests first

- `server/tests/harden.http.test.ts`: "#130: a request without a session does not get a large body parsed" (`it.fails` → `it`); "a signed-in admin can still send a backup of several MB" stays green.

## Files likely touched

- `server/src/app.ts`, `server/src/routes/data.ts`, `server/src/routes/guides.ts`

## Docs to update

`docs/behaviour.md` if a limit is documented.

## Manual check

Admin: restore a real backup, upload a guide photo; log in with a PIN and with the printed QR code.

## Resolution

`app.ts`: the global 20 MB parser is gone; after `session`, the `/api` router reads 10 kB without a session
(more → 413) and 20 MB with one (chosen by `req.role`, the plan's second option, so no signed-in route changes).
Bodies outside `/api` are no longer parsed. QR link and login unchanged. Test: `harden.http.test.ts` #130.
