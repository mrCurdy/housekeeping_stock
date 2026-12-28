# 193 — Checklist text over the server limit is typed, refused and lost

| Type | Severity | Area | Size | Status | Depends on | Reported       |
| ---- | -------- | ---- | ---- | ------ | ---------- | -------------- |
| bug  | P2       | ui   | S    | fixed  | –          | H14 2026-12-28 |

**Kickoff:** `Fix issue 193 (docs/issues/193-checklist-field-limits.md) using the fix-issue skill.`

## Problem / request

The server limits task names to 100 characters and instructions and shift notes to 5000, but the
fields accept more. Saving then answers 400, the data is reloaded and what was typed is gone (the
editor is already closed; the note field falls back to the stored text).

## Evidence

- `shared/src/schemas.ts:69` (`name` max 100), `:100` (`description` max 5000), `:188` (note max 5000).
- `client/src/pages/checklist/TaskEditor.tsx:62` and `ShiftNotes.tsx:45`: no `maxLength`.
- The group rename field already has `maxLength={100}` (`TaskGroupCard.tsx`).

## Expected

The task name, instructions and note fields stop at the server's limits (100 / 5000 / 5000),
including text added by the instruction toolbar buttons.

## Plan

1. `shared`: export the limits next to the schemas.
2. `ui`: `maxLength` on the editor's name, `NoteEditor`'s textarea and the note field; the "New task"
   and "Add group" fields too (their text is kept on failure, but the error says nothing).

## Tests first

- `client/src/pages/harden.checklist.test.tsx`: "#193: the text fields stop at the server limits"

## Files likely touched

- `shared/src/schemas.ts`, `client/src/pages/checklist/*`, `client/src/components/ui/AddForm.tsx`

## Docs to update

none

## Manual check

Reception: paste a very long note: it is cut at the limit and saves.

## Resolution

`shared/schemas.ts` exports `NAME_MAX`, `TASK_TEXT_MAX`, `SHIFT_NOTE_MAX`; the checklist fields
(task, instructions, note, new task, new/renamed group) use them (`AddForm` takes `maxLength`). A
`NoteEditor` button or key that would pass the limit does nothing (not cut). Tests: the H14
`it.fails` is now `it`, plus the two "add" fields and a toolbar case.
