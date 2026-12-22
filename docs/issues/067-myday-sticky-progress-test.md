# 067 — MyDay test "progress bar comes before the greeting and is sticky" fails

| Type | Severity | Area | Size | Status | Depends on | Reported               |
| ---- | -------- | ---- | ---- | ------ | ---------- | ---------------------- |
| bug  | P2       | ui   | S    | fixed  | –          | fixer #065, 2026-12-06 |

**Kickoff:** `Fix issue 067 (docs/issues/067-myday-sticky-progress-test.md) using the fix-issue skill.`

## Problem / request

`client/src/pages/MyDay.test.tsx` > "progress bar comes before the greeting and is sticky" fails on
`develop` at 521371c (before #065): `AssertionError: expected +0 to be truthy`.

**Cause (dispatcher, checked):** passes at 29a5766, fails from #064 (521371c). The test renders as desktop, so
`PageHeader` portals the greeting h1 into the top header, which comes before the progress bar in the DOM
(`MyDay.test.tsx:493-498`, the `DOCUMENT_POSITION_FOLLOWING` check).

## Decision

The layout is right (#064: on desktop the title is in the top bar). Fix the test, not the page:
- desktop: the greeting h1 is in the banner; the bar comes before the page's description (the date) and is sticky;
- phone (mock `matchMedia` as `AppShell.test.tsx` does): the bar comes before the h1, as before.

## Plan

Split the test into the two cases above. Test-only change.

## Manual check

My day on a phone: the progress bar sits above the greeting and stays at the top when scrolling.

## Resolution

Split the test in `client/src/pages/MyDay.test.tsx` into two cases. Desktop: greeting h1 is in the banner, bar is sticky and before the date. Phone (`window.innerWidth = 500`, as `AppShell.test.tsx` does, no matchMedia mock needed): bar before the h1, sticky. Test-only; page unchanged. Both pass.
