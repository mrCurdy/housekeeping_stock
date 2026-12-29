# 175 — An expired session sending a large body gets 413 instead of 401

| Type | Severity | Area   | Size | Status | Depends on | Reported         |
| ---- | -------- | ------ | ---- | ------ | ---------- | ---------------- |
| bug  | P2       | server | S    | fixed  | –          | agent 2026-12-28 |

**Kickoff:** `Fix issue 175 (docs/issues/175-expired-session-large-body-413.md) using the fix-issue skill.`

## Problem / request

Follow-up of #130. With an expired or logged-out session a request over 10 kB (restore, photo upload) answers 413 "Request is too large", so the client does not show the PIN screen and the message is misleading.

## Evidence

- `server/src/app.ts`: without a session the 10 kB parser's error goes to the error handler before `requireAuth`.

## Expected

401, and the body is still not parsed. `/auth/login` and `/auth/link` keep answering 413.

## Plan

1. `app.ts`: without a session, ignore the "too large" error outside the two public login routes; `requireAuth` then answers 401.

## Tests first

- `server/tests/harden.http.test.ts`: "#175: an ended session sending more than 10 kB gets 401"

## Manual check

Log out in one tab, upload a guide photo in another: the PIN screen appears. PIN and QR login as before.

## Resolution

`app.ts`: without a session a too-large body is skipped (never parsed) and `requireAuth` answers 401; `/auth/login` and `/auth/link` still 413. QR and PIN login unchanged. Test as above.
