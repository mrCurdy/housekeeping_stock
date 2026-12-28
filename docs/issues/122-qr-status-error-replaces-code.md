# 122 — QR card: a failed status load lets the code be replaced without asking

| Type | Severity | Area | Size | Status | Depends on | Reported       |
| ---- | -------- | ---- | ---- | ------ | ---------- | -------------- |
| bug  | P2       | ui   | S    | fixed  | –          | H03 2026-12-28 |

**Kickoff:** `Fix issue 122 (docs/issues/122-qr-status-error-replaces-code.md) using the fix-issue skill.`

## Problem / request

On Settings (admin), if `GET /auth/qr` fails, the card shows "There is no QR code yet" and "Make QR
code". Pressing it sends `POST /auth/qr` with no confirmation, which revokes an existing printed code
and logs out the phones that opened it.

## Evidence

- `client/src/pages/settings/QrCard.tsx:34-37`: the error handler sets `{ active: false }`.
- `client/src/pages/settings/QrCard.tsx:47-57`: the confirmation is asked only when `status.active`.

## Expected

An unknown status is not shown as "no code": show the error (with a retry, or nothing to press), or
ask the replace confirmation before making a code. No `POST` without the admin knowing.

## Plan

1. `ui`: keep a third "unknown" state in `QrCard`. `i18n` only if a new text is added.

## Tests first

- `client/src/pages/settings/harden.qr.test.tsx`: "#122: does not replace a code unasked when its status failed to load" (`it.fails` → `it`).

## Files likely touched

- `client/src/pages/settings/QrCard.tsx`

## Docs to update

none.

## Manual check

Admin, Settings: stop the server, open the page, check the QR card offers no unconfirmed replace.

## Resolution

`QrCard` keeps a failed status load apart from "no code": it shows the error with "Try again"
and no make/revoke buttons (the error is inline, no toast).
Tests: `harden.qr.test.tsx`, two `#122` tests.
