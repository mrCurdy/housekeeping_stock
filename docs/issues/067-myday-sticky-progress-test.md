# 067 — MyDay test "progress bar comes before the greeting and is sticky" fails

| Type | Severity | Area | Size | Status | Depends on | Reported               |
| ---- | -------- | ---- | ---- | ------ | ---------- | ---------------------- |
| bug  | P2       | ui   | S    | open   | –          | fixer #065, 2026-12-06 |

**Kickoff:** `Fix issue 067 (docs/issues/067-myday-sticky-progress-test.md) using the fix-issue skill.`

## Problem / request

`client/src/pages/MyDay.test.tsx` > "progress bar comes before the greeting and is sticky" fails on
`develop` at 521371c (before #065): `AssertionError: expected +0 to be truthy`. Probably the
sticky/order check no longer matches the markup or classes after #062/#064.

## Plan

Find which assertion gives `+0`, then fix the page or update the test to the intended layout.

## Manual check

My day on a phone: the progress bar sits above the greeting and stays at the top when scrolling.

## Resolution

_(filled by the fixer)_
