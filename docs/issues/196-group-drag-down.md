# 196 — A group card dragged down does not move

| Type | Severity | Area        | Size | Status | Depends on | Reported    |
| ---- | -------- | ----------- | ---- | ------ | ---------- | ----------- |
| bug  | P1       | shared · ui | S    | fixed  | –          | H16 testing |

**Kickoff:** `Fix issue 196 (docs/issues/196-group-drag-down.md) using the fix-issue skill.`

## Problem / request

On Plan, dragging a card with several copies (x2 or more) onto a card further down leaves it where it was: the copies are split apart around the target, and the card is shown at the first copy.

## Evidence

- `client/src/pages/team/Board.tsx` `drop`: the index is computed without any of the moving ids, then `moveDayTask(…, at + k)` runs once per copy.
- `placeDayTask` (and the server's `place`) leaves out only the task being moved, so the not yet moved copies still count: [a1 a2 b c], a1+a2 onto c gives a1 b a2 c.

## Expected

The whole card lands before the card it is dropped on, on screen and after a reload. The same in a member panel.

## Plan

1. Board: order or index the single moves so the copies end up together before the target (e.g. move the last copy first, each before the previous one).
2. Check the server order matches (same PATCH sequence).

## Tests first

- `client/src/pages/harden.dispatcher.test.tsx`: "#196: a group card dragged down lands where it is dropped" (now `it.fails`; turn it back into `it`)

## Files likely touched

- `client/src/pages/team/Board.tsx`

## Docs to update

none

## Manual check

Plan, Day: add two copies of a task and two other tasks, drag the x2 card down, reload.

## Resolution

Plan, Day: drag an x2 card down past two tasks, reload
