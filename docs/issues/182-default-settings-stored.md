# 182 — Settings equal to the defaults are stored

| Type | Severity | Area        | Size | Status | Depends on | Reported          |
| ---- | -------- | ----------- | ---- | ------ | ---------- | ----------------- |
| bug  | P2       | server · db | S    | fixed  | –          | tester 2026-12-28 |

**Kickoff:** `Fix issue 182 (docs/issues/182-default-settings-stored.md) using the fix-issue skill.`

## Problem / request

The cleaning thresholds (green and yellow days) and the salute word are stored even when they equal the defaults. The cleaning-days form always sends both numbers, so pressing Save (admin, Settings) without a change stores them; after that the install no longer follows the defaults, and backups carry them. Role permissions and team levels already delete their row in this case.

## Evidence

- `server/src/db/sqlite/settings.ts:24-28`: writes `saluteText`, `cleanGreenDays`, `cleanYellowDays` as sent; `:31`, `:35` compare with the defaults for the other two
- `shared/src/schemas.ts` `normalizeStockData`: a restore keeps the default values too
- `docs/behaviour.md` Data model: `settings: … // missing = default, never stored equal to it`
- `PATCH /api/settings { saluteText: 'Tubli!', cleanGreenDays: 15, cleanYellowDays: 29 }` answers all three

## Expected

A value equal to its default deletes the row (like `rolePermissions`), and is dropped from a restored backup. The optimistic edit in `client/src/context/stock/settings.ts` does the same. One threshold may be the default while the other isn't: only the default one is dropped.

## Plan

1. `shared/`: use `DEFAULT_CLEAN_DAYS` and `DEFAULT_SALUTE_TEXT` in `normalizeStockData`.
2. `server/src/db/sqlite/settings.ts`: write `undefined` for a default value.
3. `client/src/context/stock/settings.ts`: the same in the optimistic edit.

## Tests first

- `server/tests/harden.setup.test.ts`: "#182: settings equal to the defaults are not stored" (`it.fails` → `it`)

## Files likely touched

- `server/src/db/sqlite/settings.ts`, `shared/src/schemas.ts`, `client/src/context/stock/settings.ts`

## Docs to update

none

## Manual check

none

## Resolution

Defaults (salute word, green/yellow days) are no longer stored: the server deletes the row, the client's optimistic edit and `normalizeStockData` drop them.
Tests: `harden.setup` #182 (now `it`), `shared/src/settingsDefaults.test.ts`.
