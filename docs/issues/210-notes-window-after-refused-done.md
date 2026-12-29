# 210 — The notes window says "Room cleaned" after a refused Done

| Type | Severity | Area | Size | Status | Depends on | Reported          |
| ---- | -------- | ---- | ---- | ------ | ---------- | ----------------- |
| bug  | P2       | ui   | S    | fixed  | –          | tester 2026-12-28 |

**Kickoff:** `Fix issue 210 (docs/issues/210-notes-window-after-refused-done.md) using the fix-issue skill.`

## Problem / request

On My day, Done on a General cleaning card opens the notes window at once. When the server refuses
the Done (the admin removed or changed the room, moved the task, or the phone is offline), the toast
says "Not saved" and the card is open again, but the window stays and still says "Room 305 cleaned ✓".
The member can believe the cleaning was recorded.

## Evidence

- `client/src/pages/MyDay.tsx`: `tick(...)` then `setNotesFor(mine)` without waiting for the answer;
  `notesFor` is never cleared when the request fails.
- `client/src/pages/myday/useMyDay.ts` `setDone`: a failure shows a toast and reloads, returns nothing.

## Expected

A refused or failed Done leaves no window claiming the room is cleaned (close it, or open it only
once the server has accepted the Done). The toast stays visible.

## Plan

1. `ui`: let `setDone` in `useMyDay` report success; `MyDay` closes (or only then opens) the notes
   window accordingly.

## Tests first

- `client/src/pages/harden.myday.test.tsx`: "#210: the notes window does not stay at "Room 305
  cleaned" after a refused Done" (`it.fails` → `it`)

## Files likely touched

- `client/src/pages/MyDay.tsx`, `client/src/pages/myday/useMyDay.ts`

## Docs to update

none

## Manual check

Member, phone: switch the network off, tap Done on a General cleaning card: toast, no "cleaned" window.

## Resolution

`setDone` answers whether the server accepted; on a refused or failed Done `MyDay` closes that task's notes window (it still opens at once). The reload after a failure is no longer awaited. Test: the H-phase repro.
