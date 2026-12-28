# 226 — Settings shows default values while the data is not loaded, and saving keeps them

| Type | Severity | Area | Size | Status | Depends on | Reported       |
| ---- | -------- | ---- | ---- | ------ | ---------- | -------------- |
| bug  | P1       | ui   | S    | fixed  | –          | H19 2026-12-28 |

**Kickoff:** `Fix issue 226 (docs/issues/226-settings-defaults-while-data-missing.md) using the fix-issue skill.`

## Problem / request

`/settings` has no loading or error state. Until `/data` answers (slow network) or after it failed, the cards show the empty dataset: default role permissions, default levels and thresholds, no rooms, and no error. A tick in Roles then sends the defaults plus that tick, replacing the admin's own role permissions (it can give a role back access that was taken away).

## Evidence

- `client/src/pages/Settings.tsx`: never reads `loading` / `loadError` from `useStock()`.
- `client/src/pages/settings/RolesCard.tsx`: `perms = data.settings.rolePermissions ?? DEFAULT_ROLE_PERMISSIONS`, every tick PATCHes the whole object.
- With `/data` answering 500, ticking "Inventory count" for Reception sends one `PATCH /api/settings`.
- `TeamLevelsCard`, `SaluteCard`, the thresholds form and `DataCard` (Excel: "no data") read the same empty dataset.

## Expected

Like the other pages: a spinner until the data is there, and on failure the "Could not load the data" alert with Try again; no settings control that reads the dataset is usable before the first successful load.

## Plan

1. ui: in `Settings.tsx` take `loading`, `loadError`, `reload`; render the cards only once a load has succeeded (`loading` turns false on a failure too, so it is not enough: the context may need a `loaded` flag).
2. PIN and QR cards use their own endpoints and may stay.

## Tests first

- `client/src/harden.roles.test.tsx`: "#226: /settings says the data did not load"
- `client/src/harden.roles.test.tsx`: "#226: a role tick while the data is not loaded does not save the defaults"

## Files likely touched

- `client/src/pages/Settings.tsx`
- `client/src/context/StockContext.tsx`

## Docs to update

`docs/behaviour.md` (Settings).

## Manual check

Admin, server stopped after login, reload /settings: an error, no role checkboxes.

## Resolution

`StockContext` has a `loaded` flag (true after the first successful `/data`); `Settings.tsx` renders
the dataset cards (Roles, Data incl. Restore, fireworks text, levels, room cards) only then, with a
spinner or the load alert before. PIN and QR cards stay (own endpoints; QR's own failure is #122).
Tests in `harden.roles.test.tsx`: the two `it.fails` flipped, plus recovery and loading cases.
