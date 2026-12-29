# 123 — QR key: with `npm run dev` the scanned phone lands on the PIN screen

| Type | Severity | Area      | Size | Status | Depends on | Reported       |
| ---- | -------- | --------- | ---- | ------ | ---------- | -------------- |
| bug  | P2       | auth · ui | S    | fixed  | –          | H03 2026-12-28 |

**Kickoff:** `Fix issue 123 (docs/issues/123-qr-key-lost-under-strictmode.md) using the fix-issue skill.`

## Problem / request

Development builds only (React `StrictMode` runs effects twice; production is not affected). Opening
`/?key=<token>` shows the PIN screen although the link call succeeds; a reload then shows the app.

## Evidence

- `client/src/context/AuthContext.tsx:68-97`: the first effect run takes the key and posts
  `/auth/link`, then is cancelled; the second run finds no key, asks `/auth/me` while the link call is
  still running, gets 401 and shows Login.
- `client/src/main.tsx:14`: the app is rendered inside `StrictMode`.

## Expected

The QR link logs the device in under `StrictMode` too: both runs wait for the same link request (or
the check runs once), and the key is still removed from the address before anything is sent.

## Plan

1. `ui`: in `AuthContext.tsx`, keep the key exchange promise in a ref (or module scope) so the second
   run awaits it.

## Tests first

- `client/src/context/harden.qr.test.tsx`: "#123: logs in from the QR key under StrictMode (npm run dev)" (`it.fails` → `it`).

## Files likely touched

- `client/src/context/AuthContext.tsx`

## Docs to update

none.

## Manual check

`npm run dev`: make a QR code, open its address in a private window: the housekeeper's page opens.

## Resolution

`AuthProvider` keeps the `/auth/link` request in a ref, so the second StrictMode run waits for it
before asking `/auth/me`. The key still leaves the address before anything is sent; link format
and server unchanged. Test: `harden.qr.test.tsx` `#123` (`it.fails` -> `it`).
