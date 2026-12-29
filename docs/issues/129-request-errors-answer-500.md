# 129 — A bad or too large request answers 500 instead of 4xx

| Type | Severity | Area   | Size | Status | Depends on | Reported          |
| ---- | -------- | ------ | ---- | ------ | ---------- | ----------------- |
| bug  | P2       | server | S    | fixed  | –          | tester 2026-12-28 |

**Kickoff:** `Fix issue 129 (docs/issues/129-request-errors-answer-500.md) using the fix-issue skill.`

## Problem / request

Errors raised by Express and body-parser carry their own 4xx status, but the error handler only knows `HttpError` and malformed JSON. A backup over 20 MB, an unknown charset or encoding, or a broken `%` in the URL answers 500 "server error", also without a session, and is logged as an unhandled error.

## Evidence

- `server/src/middleware/error.ts:19`: only `entity.parse.failed` is mapped
- `POST /api/restore` with 21 MB, `charset=latin9`, `Content-Encoding: compress`, `DELETE /api/items/%E0%A4%A` all answer 500

## Expected

413, 415, 415 and 400 with `{ error: { message, code } }`; no stack, path or input echoed. The restore page shows an understandable message for a too large file (not "server error").

## Plan

1. `errorHandler`: an error with `status`/`statusCode` 400–499 answers that status with a generic message and code (`BAD_REQUEST`, `PAYLOAD_TOO_LARGE`…), not logged as an error.
2. `apiErrorMessage`: known new codes, if added, in en/et/ru (`i18n`).

## Tests first

- `server/tests/harden.http.test.ts`: "#129: a client mistake in the request is a 4xx, not a 500" (`it.fails` → `it`).

## Files likely touched

- `server/src/middleware/error.ts`

## Docs to update

none.

## Manual check

Admin: restore from a file larger than 20 MB.

## Resolution

`errorHandler` answers any error carrying a 4xx `status` with that status and a generic body:
413 `PAYLOAD_TOO_LARGE`, otherwise `BAD_REQUEST` (malformed JSON keeps its message); not logged.
`apiErrorMessage` translates `PAYLOAD_TOO_LARGE` (`errors.tooLarge`, en/et/ru).
Tests: the `it.fails` in `harden.http.test.ts` is now `it` (plus body checks); new
`client/src/lib/api.test.ts`.
