# 243 — Page morph tests fail now and then in the full run

| Type | Severity | Area | Size | Status | Depends on | Reported              |
| ---- | -------- | ---- | ---- | ------ | ---------- | --------------------- |
| bug  | P2       | ui   | S    | fixed  | –          | dispatcher 2026-12-28 |

**Kickoff:** `Fix issue 243 (docs/issues/243-morph-tests-fail-under-load.md) using the fix-issue skill.`

## Problem / request

`AppShell page morph (#152) > fast clicks: only the last move runs` still fails now and then in the full
run, after the raised timeouts of #218; `RoomMorph` fast clicks was reported the same way. Find out
whether the morph code has a race or only the test depends on time.

## Evidence

- Reproduced with `AppShell.test.tsx` under 48 busy loops on 16 cores: `expected to have a length of 1
but got +0` for the goo layer; the other #152 cases that count layers fail the same way.
- `lib/morphDom.ts`: a move drops the old picture after 418 ms and ends after 1120 ms, by timers.
- The test waits for each click with `getByRole`, which takes seconds there: the move has ended.

## Expected

The tests don't depend on how fast the machine is.

## Plan

1. `AppShell.test.tsx`: hold the two end timers of a page move until the test ends the move.

## Tests first

The failing runs above, and a 1.5 s pause before each layer count (3 of the #152 cases fail).

## Files likely touched

- `client/src/components/layout/AppShell.test.tsx`

## Docs to update

none.

## Manual check

none.

## Resolution

No race in the morph code: the move simply ended by its own timers while the test was still querying.
`AppShell.test.tsx` (#152 block) holds the two timers and ends the move itself (`SETTLE_MS` is now exported
from `morphDom.ts`). With a 1.5 s pause before each layer count all cases pass (3 failed before), also under load.
`RoomMorph` fast clicks did not fail in any run and counts layers right after the click; only its 3 s
`settled` override of the 10 s wait is removed.
