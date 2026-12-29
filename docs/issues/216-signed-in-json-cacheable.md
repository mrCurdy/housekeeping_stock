# 216 — Signed-in JSON answers may be stored in the browser cache

| Type | Severity | Area   | Size | Status | Depends on | Reported        |
| ---- | -------- | ------ | ---- | ------ | ---------- | --------------- |
| bug  | P2       | server | S    | fixed  | –          | user 2026-12-28 |

**Kickoff:** `Fix issue 216 (docs/issues/216-signed-in-json-cacheable.md) using the fix-issue skill.`

## Problem / request

Only `GET /data` sends `Cache-Control: no-store`. Every other signed-in answer (a member's day, read marks, guide text, default-PIN warnings, QR status) may be written to the HTTP cache on disk and stays there after logout, on a phone several people use.

## Evidence

- `server/src/routes/data.ts:25`: the only `no-store`
- `server/src/app.ts`: the `api` router sets no cache header; Express adds an ETag, so the browser stores the body and revalidates

## Expected

Every `/api` JSON answer carries `Cache-Control: no-store`. Guide images keep `private, max-age=31536000, immutable`.

## Plan

1. In `app.ts`, set `Cache-Control: no-store` once on the `api` router (server only); `routes/guides.ts` still overrides it for images, `routes/data.ts` can drop its own.
2. `docs/behaviour.md`, the access section: one line.

## Tests first

- `server/tests/harden.device.test.ts`: "#216: no signed-in JSON may be stored by the browser" (turn `it.fails` into `it`)

## Files likely touched

- `server/src/app.ts`

## Docs to update

`docs/behaviour.md` (sessions).

## Manual check

DevTools, Network, any API call: `Cache-Control: no-store`.

## Resolution

`app.ts` sets `Cache-Control: no-store` on the whole `api` router; `routes/data.ts` dropped its own,
`routes/guides.ts` still overrides for images. Test: `harden.device.test.ts` #216 (`it.fails` → `it`).
