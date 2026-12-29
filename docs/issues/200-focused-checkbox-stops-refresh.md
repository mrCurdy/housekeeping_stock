# 200 — A ticked checkbox keeps the focus and stops the refresh

| Type | Severity | Area | Size | Status | Depends on | Reported       |
| ---- | -------- | ---- | ---- | ------ | ---------- | -------------- |
| bug  | P1       | ui   | S    | fixed  | –          | H10 2026-12-28 |

**Kickoff:** `Fix issue 200 (docs/issues/200-focused-checkbox-stops-refresh.md) using the fix-issue skill.`

## Problem / request

After ticking a task (any role) the checkbox keeps the focus, and both the 15 s poll and the
refresh on returning to the window are skipped until the user taps elsewhere. A shared tablet left
like that shows old data for hours and misses other devices' changes. The skip is meant for text
being typed.

## Evidence

- `client/src/context/StockContext.tsx:63-66`: `isTyping` is true for every `HTMLInputElement`,
  checkboxes and radios included; used at `:105`.
- `client/src/pages/checklist/TaskList.tsx:143`, `pages/checklist/TaskNote.tsx:53`: ticks are
  `<input type="checkbox">`.
- UI path: Checklist → tick a task → leave the device; change anything on another one.

## Expected

The refresh is skipped only while text is being typed (text-like inputs and textareas); a focused
checkbox, radio or file input doesn't stop it.

## Plan

1. `ui`: narrow `isTyping` by input type; update the comment and `docs/behaviour.md` if it words
   the rule.

## Tests first

- `client/src/pages/harden.transfer.test.tsx`: `it.fails('#200: …')`.

## Files likely touched

- `client/src/context/StockContext.tsx`

## Resolution

`isTyping` (StockContext) ignores inputs of type checkbox, radio, file, button, submit and reset.
Tests: `harden.transfer.test.tsx` (`#200` tick, and a focused text field still holds the refresh off).
