# 192 — An open task editor saves another day's wording after the date changes

| Type | Severity | Area | Size | Status | Depends on | Reported       |
| ---- | -------- | ---- | ---- | ------ | ---------- | -------------- |
| bug  | P1       | ui   | S    | fixed  | –          | H14 2026-12-28 |

**Kickoff:** `Fix issue 192 (docs/issues/192-task-editor-stale-day.md) using the fix-issue skill.`

## Problem / request

On `/checklist` (admin), a task opened with ✎ stays open when the date is changed. The fields keep
the old day's name and instructions, the hint already names the new day, and Save (even with nothing
typed) writes the old wording from the new day on, replacing that day's and later wordings.

## Evidence

- `client/src/pages/checklist/TaskEditor.tsx:40`: name and description are state taken at mount.
- `client/src/pages/checklist/TaskList.tsx:39`: `editing` (task id) survives a date change.
- `TaskEditor.tsx:52`: Save compares with the new day's `task`, so the untouched old text counts as
  a change. UI path: previous day → ✎ → Today → Save → `PATCH /api/tasks/:id` with the old text.

## Expected

Untouched text is never saved to another day: e.g. the editor closes (or is re-created) when the
selected day changes. A draft being typed when midnight passes should not silently replace wording
with the previous day's untouched fields.

## Plan

1. `ui`: key the editor on the day, or close it when `date` changes, in `TaskList`.

## Tests first

- `client/src/pages/harden.checklist.test.tsx`: "#192: an editor left open over a day change does not save the old wording"

## Files likely touched

- `client/src/pages/checklist/TaskList.tsx`

## Docs to update

`docs/behaviour.md` (`/checklist`).

## Manual check

Admin: open ✎ on a past day, press Today: no old text can be saved to today.

## Resolution

`TaskList` keys `TaskEditor` on the selected day, so a day change (also at midnight) re-creates it
from that day's wording; an unsaved draft is dropped. Test: the H14 `it.fails` is now `it`.
