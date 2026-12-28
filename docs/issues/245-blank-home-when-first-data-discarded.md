# 245 — `/` is blank when the first loaded data is discarded

| Type | Severity | Area | Size | Status | Depends on | Reported       |
| ---- | -------- | ---- | ---- | ------ | ---------- | -------------- |
| bug  | P2       | ui   | S    | fixed  | –          | review of #227 |

**Kickoff:** `Fix issue 245 (docs/issues/245-blank-home-when-first-data-discarded.md) using the fix-issue skill.`

## Problem / request

If a change is sent while the first `/data` request runs, its answer is discarded. `loaded` stays false until the next poll: `/` shows nothing for up to 15 s, with no spinner.

## Evidence

- `client/src/context/StockContext.tsx` `reload`: the discard branch sets nothing and asks nothing again.
- `client/src/components/layout/AppShell.tsx` `HomeRedirect`: renders nothing while `!ready` without an error.

## Expected

The first load is asked again as soon as no change is pending; `/` shows a spinner while waiting.

## Plan

1. ui: until a load has succeeded, `reload` retries a discarded answer and `send` reloads when the last request ends.
2. ui: `HomeRedirect` shows `Spinner`.

## Tests first

- `client/src/context/StockContext.test.tsx`: change pending / already done when the first data arrives; spinner at `/`.

## Files likely touched

see Plan

## Docs to update

`docs/behaviour.md`.

## Manual check

–

## Resolution

Until a `/data` answer has been taken over, `reload` retries a discarded one and `send` reloads when nothing is pending; `HomeRedirect` shows `Spinner`.
Tests: `StockContext.test.tsx` (#245, three cases), seen failing first.
