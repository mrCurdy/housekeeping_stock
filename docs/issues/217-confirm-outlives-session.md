# 217 — A confirm dialog stays open on the PIN screen after the session ends

| Type | Severity | Area | Size | Status | Depends on | Reported        |
| ---- | -------- | ---- | ---- | ------ | ---------- | --------------- |
| bug  | P2       | ui   | S    | fixed  | –          | user 2026-12-28 |

**Kickoff:** `Fix issue 217 (docs/issues/217-confirm-outlives-session.md) using the fix-issue skill.`

## Problem / request

When the session ends while an "Are you sure?" dialog is open (the 15 s poll answers 401), the PIN screen appears with the dialog still on top, naming what was about to be changed. It survives into the next login; confirming it then runs the old session's action with the new session's cookie.

## Evidence

- `client/src/App.tsx`: `ConfirmProvider` is above `AuthProvider`, so ending the session does not unmount its dialog
- `client/src/context/ConfirmContext.tsx`: nothing listens for `AUTH_EXPIRED`; the pending promise keeps the old closure (for example `await api.delete(...)` after `confirm()`)

## Expected

The end of a session (401 or logout) closes an open confirm dialog and resolves it with `false`; nothing is sent.

## Plan

1. `ui` skill: in `ConfirmContext` settle(false) when the session ends (listen for `AUTH_EXPIRED`, or move the provider inside the authenticated tree, keeping `test/render.tsx` the same as `App.tsx`).
2. No new text.

## Tests first

- `client/src/context/harden.device.test.tsx`: "#217: a confirm dialog of an ended session is not left on the PIN screen" (turn `it.fails` into `it`)

## Files likely touched

- `client/src/context/ConfirmContext.tsx`

## Docs to update

`docs/behaviour.md` (sessions).

## Manual check

Admin on two tabs: open a delete confirm in one, log out in the other, wait 15 s: PIN screen without the dialog.

## Resolution

`ConfirmContext` settles the open dialog with `false` on `AUTH_EXPIRED` (the provider stays where it
was). Test: `context/harden.device.test.tsx` #217 (`it.fails` → `it`).
