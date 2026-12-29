# 227 — A failed first load redirects by the default role permissions

| Type | Severity | Area | Size | Status | Depends on | Reported       |
| ---- | -------- | ---- | ---- | ------ | ---------- | -------------- |
| bug  | P2       | ui   | S    | fixed  | –          | H19 2026-12-28 |

**Kickoff:** `Fix issue 227 (docs/issues/227-failed-first-load-redirects-by-default-roles.md) using the fix-issue skill.`

## Problem / request

When the first `/data` request fails, `ready` becomes true although the role permissions are unknown. `AppShell` then redirects with the default matrix: a reception phone with the Stock page granted is moved from `/stock` to `/checklist` and stays there after the data arrives (a revoked page is shown the other way round).

## Evidence

- `client/src/context/StockContext.tsx`: `permissions = { rolePermissions, ready: !loading }`; the failure branch of `reload` sets `loading` false.
- `client/src/context/PermissionsContext.ts`: "`can` then uses the defaults, so don't redirect yet".

## Expected

No redirect until a `/data` load has succeeded: the requested page stays, shows its load error and works after the retry.

## Plan

1. ui: make `ready` mean "a load succeeded" (a `loaded` flag, as `GuidesContext` has); check `HomeRedirect`, which renders nothing until `ready`, so `/` must still show the error (not a blank page).
2. Do together with #226 (same flag).

## Tests first

- `client/src/harden.roles.test.tsx`: "#227: a failed first load does not move a deep link by the default roles"
- add: `/` with `/data` failing shows the error, not a blank page.

## Files likely touched

- `client/src/context/StockContext.tsx`
- `client/src/components/layout/AppShell.tsx`

## Docs to update

`docs/behaviour.md` if it describes the redirect.

## Manual check

Reception with Stock granted, offline reload of /stock, then back online: still on Stock.

## Resolution

`PermissionsContext.ready` is now `loaded` (a successful `/data`), not `!loading`. `HomeRedirect` shows
the load error with Try again at `/` instead of nothing. `Settings.tsx` shows the PIN card only with
`can('pins')`, since a failed load no longer redirects a non-admin away. Tests in `harden.roles.test.tsx`.
