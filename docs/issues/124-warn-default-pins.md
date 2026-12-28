# 124 — Warn the admin in the app while default PINs are in use

| Type    | Severity | Area      | Size | Status | Depends on | Reported        |
| ------- | -------- | --------- | ---- | ------ | ---------- | --------------- |
| feature | P2       | auth · ui | M    | fixed  | –          | user 2026-12-28 |

**Kickoff:** `Fix issue 124 (docs/issues/124-warn-default-pins.md) using the fix-issue skill.`

## Problem / request

Default PINs (1234 / 1111 / 0000) work in production until changed; only a log line says so. User approved: warn the admin in the app.

## Evidence

- `server/src/auth/pins.ts` `seedPins`, `DEFAULT_PINS`; H01 Questions in `docs/hardening/H01.md`.

## Expected

- While any role's PIN equals its built-in default, the admin (only) sees a warning naming the roles, with a link to Settings; it goes away after the PIN is changed, without a re-login.
- No other login learns this. The PIN itself is never sent. Login is not blocked.

## Plan

1. server: admin-only information (e.g. an `allow`-guarded route with the PINs permission); verify against the stored hashes, not on every poll if costly.
2. ui: a warning for the admin in the layout or Settings. i18n en/et/ru.

## Tests first

- server: admin gets the list of default roles, empty after changing; other logins 401/403; add the route to the matrix in `harden.authz.test.ts`.
- client: warning shown to the admin only.

## Files likely touched

see Plan

## Docs to update

`docs/behaviour.md` (auth), `docs/structure.md` (routes), skill `auth`.

## Manual check

Fresh install, log in as admin: warning; change PINs: gone.

## Resolution

`GET /auth/default-pins` (`allow('pins')`) checks the stored hashes (result cached per hash); `DefaultPinsWarning` in `AppShell` shows the roles to the admin and links to Settings; `PinForm` fires `PINS_CHANGED` so it updates at once.
Tests: `server/tests/defaultPins.test.ts`, `harden.authz` matrix, `DefaultPinsWarning.test.tsx`.
