# 199 — An edit form left open writes old values over another device's change

| Type | Severity | Area | Size | Status | Depends on | Reported       |
| ---- | -------- | ---- | ---- | ------ | ---------- | -------------- |
| bug  | P1       | ui   | M    | fixed  | –          | H10 2026-12-28 |

**Kickoff:** `Fix issue 199 (docs/issues/199-edit-forms-write-old-values.md) using the fix-issue skill.`

## Problem / request

An edit form (admin) takes its fields from the data when it opens. When another device saves the
same thing and this device refreshes while the form is open, Save (even with nothing typed) sends
the old values back and the other device's change is lost.

## Evidence

- `client/src/pages/checklist/TaskEditor.tsx:39-55`: state from mount, compared with the refreshed
  `task`, so untouched old text counts as a change (the #192 fix covers only a date change).
- `client/src/pages/checklist/TaskGroupCard.tsx:92,149`: group rename compares with the live name.
- `client/src/pages/rooms/RoomCard.tsx:290-312`: number and type compared with the live room.
- `client/src/pages/team/TemplateDialog.tsx:104-113`: always sends title, description, minutes,
  points, flags, colour and repeat, changed or not.
- By reading, no test: `client/src/pages/team/DayTemplateDialog.tsx:65` (same comparison with the
  live name), `client/src/pages/team/FireworksDialog.tsx:51` (sends the whole salute from mount).
- `RoomDialog` is not affected (its `room` is the copy taken at opening).
- UI path: device A: Checklist → ✎ on a task; device B: change its instructions; A: wait for the
  poll (focus outside a text field), Save → B's text is replaced by the old one.

## Expected

Save sends only the fields the user changed, compared with the values the form opened with; a
field not touched is not sent and shows nothing stale afterwards. A field the user did change
still wins (last writer).

## Plan

1. `ui`: in each form keep the opening values and build the patch from the differences to them
   (TaskEditor: name and description separately; `TaskPatchInput` already takes a partial patch,
   check the schema). TemplateDialog: only changed fields (keep the #055 built-in title rule).

## Tests first

- `client/src/pages/harden.transfer.test.tsx`: the four `it.fails('#199: …')` cases.

## Files likely touched

- the files listed in Evidence

## Resolution

Each form keeps the values it opened with and sends only the differences (nothing changed: no
request): TaskEditor, task group rename, RoomCard editor, TemplateDialog, DayTemplateDialog,
FireworksDialog. The salute is stored as a whole, so untouched fields are taken from the stored
one. Typed input is never reset by a refresh. Tests: `harden.transfer.test.tsx` (9 `#199` cases).
