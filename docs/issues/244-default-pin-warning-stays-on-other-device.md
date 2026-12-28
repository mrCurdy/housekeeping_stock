# 244 — The default-PIN warning stays on another open admin device

| Type | Severity | Area | Size | Status | Depends on | Reported       |
| ---- | -------- | ---- | ---- | ------ | ---------- | -------------- |
| bug  | P2       | ui   | S    | fixed  | –          | review of #124 |

**Kickoff:** `Fix issue 244 (docs/issues/244-default-pin-warning-stays-on-other-device.md) using the fix-issue skill.`

## Problem / request

The warning is asked only on app open and after a PIN change on the same device. An admin app left open elsewhere keeps warning after the PIN was changed, until it is reopened.

## Evidence

- `client/src/components/layout/DefaultPinsWarning.tsx`: listens to `PINS_CHANGED` only.

## Expected

The warning on an open device goes away by itself (and on returning to it). No extra requests while there is no warning.

## Plan

1. ui: while the warning is shown, ask again every `POLL_MS` and on window focus (not while the document is hidden).

## Tests first

- `DefaultPinsWarning.test.tsx`: PIN changed on the server only, gone after `POLL_MS` / focus; no re-asking without a warning.

## Files likely touched

see Plan

## Docs to update

`docs/behaviour.md` (auth).

## Manual check

Two admin devices: change the default PIN on one; the other's warning goes within 15 s.

## Resolution

While the warning shows, `DefaultPinsWarning` re-asks every `POLL_MS` and on focus (skipped when hidden); nothing extra without a warning.
Tests: `DefaultPinsWarning.test.tsx` (#244, interval and focus), seen failing first.
