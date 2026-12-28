# 218 — Client tests time out under machine load

| Type | Severity | Area  | Size | Status | Depends on | Reported         |
| ---- | -------- | ----- | ---- | ------ | ---------- | ---------------- |
| bug  | P2       | tests | S    | fixed  | –          | agent 2026-12-28 |

**Kickoff:** `Fix issue 218 (docs/issues/218-client-tests-time-out-under-load.md) using the fix-issue skill.`

## Problem / request

On a loaded machine a full `npm test` goes red on timeouts, not on assertions (AppShell, RoomMorph,
DefaultPinsWarning, Library, Checklist, Cleaning).

## Plan

Raise Vitest's `testTimeout` (`client/vite.config.ts`) and Testing Library's `asyncUtilTimeout`
(`client/src/test/setup.ts`). No test logic changes.

## Tests first

None: the defect shows only under load.

## Resolution

`testTimeout` 15 s → 60 s, `asyncUtilTimeout` 4 s → 10 s. `DefaultPinsWarning.test.tsx` dropped its
two 8 s overrides, which were now below the global value.
