# 121 — A failed logout is shown as done

| Type | Severity | Area | Size | Status | Depends on | Reported          |
| ---- | -------- | ---- | ---- | ------ | ---------- | ----------------- |
| bug  | P2       | auth | S    | fixed  | –          | tester 2026-12-28 |

**Kickoff:** `Fix issue 121 (docs/issues/121-failed-logout-shown-as-done.md) using the fix-issue skill.`

## Problem / request

When `POST /auth/logout` fails (offline, weak wifi, 5xx) the client still shows the PIN screen. The
httpOnly cookie and the server session stay valid, so on a shared phone the next reload opens the app
as the previous person. Any role and members.

## Evidence

- `client/src/context/AuthContext.tsx:122`: `try { await api.post('/auth/logout') } finally { setMe(null) }`;
  the rejection is also left unhandled (`onClick={logout}` in `AppShell.tsx`).

## Expected

A failed logout is not presented as success: the app stays logged in and says that logout failed
(toast), so it can be tried again. A successful one works as now.

## Plan

1. ui (`ui` skill): `AuthContext.logout` calls `setMe(null)` only on success; on failure show an error toast.
2. i18n (`i18n` skill): a short "not logged out" title in en/et/ru.

## Tests first

- `client/src/context/harden.session.test.tsx`: "#121: a logout the server did not do is not shown as
  logged out" (`it.fails` → `it`)

## Files likely touched

- `client/src/context/AuthContext.tsx`, `client/src/i18n/*`

## Docs to update

`docs/behaviour.md` (auth), if it describes logout.

## Manual check

Phone: switch wifi off, press Log out: the app stays and shows an error; with wifi on it logs out.

## Resolution

`AuthContext.logout` shows the PIN screen only when the server did the logout (or answers 401:
the session is already gone); otherwise an error toast `auth.logoutFailed` (en/et/ru).
Tests: `harden.session.test.tsx`, two `#121` tests.
