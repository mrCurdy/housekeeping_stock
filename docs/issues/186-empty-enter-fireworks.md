# 186 — Enter on an empty last row plays the fireworks

| Type | Severity | Area | Size | Status | Depends on | Reported        |
| ---- | -------- | ---- | ---- | ------ | ---------- | --------------- |
| bug  | P2       | ui   | S    | fixed  | –          | test 2026-12-28 |

**Kickoff:** `Fix issue 186 (docs/issues/186-empty-enter-fireworks.md) using the fix-issue skill.`

## Problem / request

Inventory count, one room, housekeeper or admin: with every item but one counted, pressing Enter in the empty last field plays the "room done" fireworks although nothing was counted (the Save button is correctly disabled).

## Evidence

- `client/src/pages/counter/RoomCountList.tsx:55-57`: `completes` does not require `value !== null`; `onKeyDown` (`:150`) calls `submit` whatever the row state

## Expected

Fireworks only when a number is saved for the last uncounted item (`docs/behaviour.md`: "Saving a room's last uncounted item plays the fireworks").

## Plan

1. ui (`ui` skill): require `value !== null` for `completes` (or ignore Enter on an empty row).

## Tests first

Turn these `it.fails` back into `it`:

- `client/src/pages/harden.counter.test.tsx`: "#186: Enter on the last empty row sets off no fireworks"

## Files likely touched

- `client/src/pages/counter/RoomCountList.tsx`

## Docs to update

none

## Manual check

Count all items but one, press Enter in the empty field: no fireworks.

## Resolution

`completes` now requires a number (`value !== null`).
Tests: `harden.counter` #186 (now `it`).
