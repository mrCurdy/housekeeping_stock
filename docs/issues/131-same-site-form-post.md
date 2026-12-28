# 131 — A form post from another page on the same host is accepted with the session cookie

| Type | Severity | Area               | Size | Status | Depends on | Reported          |
| ---- | -------- | ------------------ | ---- | ------ | ---------- | ----------------- |
| bug  | P2       | server · auth · ui | S    | fixed  | –          | tester 2026-12-28 |

**Kickoff:** `Fix issue 131 (docs/issues/131-same-site-form-post.md) using the fix-issue skill.`

## Problem / request

SameSite=Lax treats other ports of the same host (and sibling subdomains) as the same site, and the server checks neither origin nor content type. A page served by another service there can, in a signed-in admin's browser, post to routes that need no body: `POST /api/auth/qr` (the printed QR code and its sessions stop working), `POST /api/auth/logout`, `POST /api/team/days/:date/copy-to-next`.

## Evidence

- `server/src/auth/sessions.ts:15`: `sameSite: 'lax'` is the only CSRF protection
- `server/src/routes/auth.ts:92`: `POST /qr` takes no body
- A form-encoded POST with `Origin: http://host:81` and the cookie replaces the code

## Expected

A state-changing request that a plain HTML form (or a no-CORS fetch) could send is refused (403/415) and changes nothing. The app, the Vite proxy (`changeOrigin: true`, so Host differs from Origin) and a reverse proxy keep working.

## Plan

1. `server`: for methods other than GET/HEAD/OPTIONS require `Content-Type: application/json` (not sendable by a form), also for empty bodies, via `HttpError`.
2. `client/src/lib/api.ts`: always send that header on those methods.
3. Do not rely on `Sec-Fetch-*` (not sent over plain http) or compare `Origin` with `Host`. The long-printed QR code (`<origin>/?key=`, possibly `http://host:3000`) must keep working: no forced https, no change of host, port or link format. The GET page load and `POST /api/auth/link` (JSON already) are unaffected. Existing bodyless requests in server tests need the header.

## Tests first

- `server/tests/harden.http.test.ts`: "#131: a form post from another page on the same host cannot replace the QR code" (`it.fails` → `it`).

## Files likely touched

- `server/src/app.ts`, `client/src/lib/api.ts`, server tests

## Docs to update

`docs/behaviour.md` (login/sessions), skill `auth`.

## Manual check

Admin and housekeeper: log out, copy a day to the next, remove something; scan the printed QR code.

## Resolution

`middleware/jsonPost.ts`: a POST that isn't `application/json` answers 415 (`UNSUPPORTED_MEDIA_TYPE`, "reload the page" message); `lib/api.ts` sends the header on every non-GET. No change to host, port, links, cookies or the QR code.
Differs from the plan: only POST is checked. PUT/PATCH/DELETE can't be sent cross-origin without a preflight, and checking them would break removals in tabs left open across the deploy; such a tab only fails on logout, new QR code and copy-to-next until reloaded.
Tests: `harden.http` #131 (two) and form-body test now 415; `lib/apiContentType.test.ts`; bodyless posts in server tests send the header.
