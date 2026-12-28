# 155 — Flaky leak test: '9876' also matches the log line's "time"

| Type | Severity | Area   | Size | Status | Depends on | Reported         |
| ---- | -------- | ------ | ---- | ------ | ---------- | ---------------- |
| bug  | P2       | server | S    | fixed  | –          | agent 2026-12-28 |

**Kickoff:** `Fix issue 155 (docs/issues/155-leak-test-matches-timestamp.md) using the fix-issue skill.`

## Problem / request

The test that checks the request log for leaked secrets fails now and then with no leak: the short
string `9876` (the PIN sent in a broken body) can occur inside a log line's `"time"` timestamp or
another number. Affects development only, no role.

## Evidence

- `server/tests/harden.leaks.test.ts:156`: `expect(log).not.toContain('9876')` searches the whole
  joined log, timestamps included.

## Expected

The test fails only when the PIN itself is logged, at any time of day, and still fails on a real
leak.

## Plan

1. In the test, parse each log line and drop the volatile fields (`time`, and `pid`,
   `responseTime`/request ids if present) before the `9876` check, or match the PIN only where it
   is not part of a longer number. Keep the other assertions. No product code changes.

## Tests first

- `server/tests/harden.leaks.test.ts`: the same case with a fixed time whose value contains `9876`
  (fake timers or a synthetic log line): fails before the change, passes after; a line that really
  holds the PIN still fails the check.

## Files likely touched

- `server/tests/harden.leaks.test.ts`

## Docs to update

none

## Manual check

none

## Resolution

The test drops `time`, `pid`, `hostname` and `responseTime` from each log line before the checks, and runs with a fixed clock whose value holds `9876` (failed before). A second case shows a logged PIN is still found. No product code changes.
