# 132 — "Download PNG" of the QR code is blocked by the CSP in production

| Type | Severity | Area | Size | Status | Depends on | Reported          |
| ---- | -------- | ---- | ---- | ------ | ---------- | ----------------- |
| bug  | P1       | ui   | S    | fixed  | –          | tester 2026-12-28 |

**Kickoff:** `Fix issue 132 (docs/issues/132-qr-png-download-blocked-by-csp.md) using the fix-issue skill.`

## Problem / request

On Settings the admin presses Download PNG on a freshly made QR code. The client turns the code into a `data:` URL and `fetch`es it; the production server's `default-src 'self'` also governs `connect-src`, so the browser refuses and only an "offline" toast appears. The code is shown once, so it may be lost for printing from a file (Print still works). Dev has no CSP, so it works there.

## Evidence

- `client/src/lib/qr.ts:13`: `await (await fetch(dataUrl)).blob()`
- `server/src/app.ts:39`: no `connectSrc`, helmet's `default-src 'self'` applies; `data:` is not matched by `'self'`

## Expected

The PNG downloads in production without loosening the CSP.

## Plan

1. `lib/qr.ts`: build the Blob without `fetch` (decode the base64, or `QRCode.toCanvas` + `toBlob`). The encoded link stays unchanged. The long-printed QR code (`<origin>/?key=`, possibly `http://host:3000`) must keep working: no forced https, no change of host, port or link format.

## Tests first

- `client/src/lib/harden.qr.test.ts`: "#132: does not fetch a data: URL (connect-src is only self)" (`it.fails` → `it`).

## Files likely touched

- `client/src/lib/qr.ts`

## Docs to update

none.

## Manual check

Production build (`npm run build && npm start` on a throwaway DB): make a code, Download PNG, scan it. Note that making a new code revokes the printed one, so never on the live server.

## Resolution

`lib/qr.ts` decodes the data URL's base64 into the PNG Blob instead of `fetch`ing it; CSP unchanged.
The encoded link (content and format) is unchanged, so printed codes keep working.
Test: `client/src/lib/harden.qr.test.ts` (`it.fails` -> `it`).
