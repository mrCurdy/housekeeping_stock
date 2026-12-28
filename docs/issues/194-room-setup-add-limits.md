# 194 — Room setup "add" fields accept more than the server limit

| Type | Severity | Area | Size | Status | Depends on | Reported       |
| ---- | -------- | ---- | ---- | ------ | ---------- | -------------- |
| bug  | P2       | ui   | S    | fixed  | –          | H15 2026-12-28 |

**Kickoff:** `Fix issue 194 (docs/issues/194-room-setup-add-limits.md) using the fix-issue skill.`

## Problem / request

The server limits unit, unit group, status and room type names to 100 characters. The rename fields
stop there, the four "add" fields in Settings don't: a longer name is typed, then refused with 400.
The text stays in the field, but nothing says why.

## Evidence

- `shared/src/schemas.ts:73` (`name` max `NAME_MAX`), `:223`, `:226`, `:237`.
- `client/src/pages/settings/UnitGroups.tsx:189` and `:198`, `MasterList.tsx:111`: `AddForm` without
  `maxLength` (the prop exists since #193).

## Expected

The "New unit", "New group", "New status" and "New room type" fields stop at `NAME_MAX`.

## Plan

1. `ui`: pass `maxLength={NAME_MAX}` to the three `AddForm` uses.

## Tests first

- `client/src/pages/settings/harden.rooms.test.tsx`: "#194: every "add" field stops at the server limit"

## Files likely touched

- `client/src/pages/settings/UnitGroups.tsx`, `MasterList.tsx`

## Docs to update

none

## Manual check

Admin, Settings, Rooms: paste a very long name into "New unit": it is cut at 100.

## Resolution

The three `AddForm` uses (four fields) pass `maxLength={NAME_MAX}`. The tester's #194 test is now a plain `it` (seen failing first).
