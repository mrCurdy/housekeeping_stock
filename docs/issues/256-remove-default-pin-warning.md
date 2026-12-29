# 256 — Remove the default-PIN warning

| Type   | Severity | Area                      | Size | Status | Depends on | Reported        |
| ------ | -------- | ------------------------- | ---- | ------ | ---------- | --------------- |
| change | P2       | ui · server · auth · i18n | S    | fixed  | –          | user 2026-12-29 |

**Kickoff:** `Fix issue 256 (docs/issues/256-remove-default-pin-warning.md) using the fix-issue skill.`

## Problem / request

"I want you to remove default pin note." The admin's "Default PINs are in use" warning (#124, #244)
is to go completely. PINs, QR and auth behaviour stay as they are.

## Expected

No warning on any page; `GET /api/auth/default-pins` is gone (404). Seeding, env PIN priority,
startup log lines and the README / `.env.example` first-start PINs stay.

## Plan

1. Server: drop the route and `defaultPinRoles`.
2. Client: drop `DefaultPinsWarning`, `PINS_CHANGED`, `settings.pins.defaults`/`change` (en/et/ru).
3. Docs: behaviour, structure, `auth` and `ui` skills, hardening notes.

## Tests first

- `server/tests/defaultPins.test.ts`: "the route is gone"
- `client/src/components/layout/noDefaultPinsNote.test.tsx`: "the admin sees no default-PIN warning"

## Manual check

Admin with the built-in PINs: no warning on any page.

## Resolution

Removed `DefaultPinsWarning` and its test, `PINS_CHANGED`, the `settings.pins.defaults`/`change` texts,
`GET /auth/default-pins` and `defaultPinRoles`. Seeding and its log lines are unchanged. Tests:
`defaultPins.test.ts` (route 404), `noDefaultPinsNote.test.tsx`.
