# 176 — Flaky test: Stock overview mouse wheel fails under load

| Type | Severity | Area | Size | Status | Depends on | Reported              |
| ---- | -------- | ---- | ---- | ------ | ---------- | --------------------- |
| bug  | P2       | ui   | S    | fixed  | –          | fixer #171 2026-12-28 |

**Kickoff:** `Fix issue 176 (docs/issues/176-flaky-stock-wheel-test.md) using the fix-issue skill.`

## Problem / request

In one full `npm test` run (before the #171 change) "the wheel over the overview scrolls it sideways and
leaves the page at the ends" failed. The file alone passed three times in a row.

## Evidence

- `client/src/pages/Stock.test.tsx:166`: `wheel({ deltaY: 100 })` was not cancelled (`true` instead of `false`).
- Not proven: the test may fire the wheel before the effect that adds the wheel listener has run, or on a
  table that was replaced after the first render.

## Expected

The test passes in every full run; a real defect behind it, if there is one, is fixed.

## Plan

1. ui: find why the listener is missing at that moment, then wait for the right state in the test or fix the hook.

## Tests first

- The same test, repeated under load

## Files likely touched

- `client/src/pages/Stock.test.tsx`

## Docs to update

None.

## Manual check

None.

## Resolution

Cause: `findByRole` can resolve before React runs the passive effects, so the wheel listener was not there yet (reproduced: about 2 of 16 parallel runs). `OverviewCard` now adds it in a `useLayoutEffect`; 48 of 48 loaded runs pass, test unchanged.
The "fast clicks" tests (AppShell, RoomMorph) pass alone and 6 in parallel; at 12–16 parallel runs they hit the 15 s test timeout. No logic cause seen, so left as they are.
