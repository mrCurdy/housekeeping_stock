# 198 — Leaving the quantity field of a card with over 50 copies removes copies

| Type | Severity | Area | Size | Status | Depends on | Reported    |
| ---- | -------- | ---- | ---- | ------ | ---------- | ----------- |
| bug  | P1       | ui   | S    | fixed  | –          | H16 testing |

**Kickoff:** `Fix issue 198 (docs/issues/198-stepper-over-50-blur.md) using the fix-issue skill.`

## Problem / request

A Day card can hold more than 50 copies (library "+" has no limit). Clicking into its number field and leaving it without typing removes all copies above 50.

## Evidence

- `client/src/pages/team/TaskGroupCard.tsx` `apply`: `n = Math.min(top, …)` with `top` = 50 is applied even when nothing was typed (`draft` undefined), so `setCount(50)` deletes the rest.

## Expected

Focus and blur without typing changes nothing (Day column and member panel).

## Plan

1. ui: in `apply`, return when `draft` is undefined.

## Tests first

- `client/src/pages/harden.dispatcher.test.tsx`: "#198: leaving the quantity field of a 51-copy card removes nothing" (now `it.fails`; turn it back into `it`)

## Files likely touched

- `client/src/pages/team/TaskGroupCard.tsx`

## Docs to update

none

## Manual check

Add 51 copies of a task, click the number, click elsewhere.

## Resolution

Add 51 copies of a task, click the number, click elsewhere: still 51
