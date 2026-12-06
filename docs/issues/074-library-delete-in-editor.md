# 074 — Library task: Delete moves from the card into the task editor

| Type   | Severity | Area | Size | Status | Depends on | Reported        |
| ------ | -------- | ---- | ---- | ------ | ---------- | --------------- |
| change | P2       | ui   | S    | fixed  | –          | user 2026-12-06 |

**Kickoff:** `Fix issue 074 (docs/issues/074-library-delete-in-editor.md) using the fix-issue skill.`

## Problem / request

> "remove the delete btn from the tas card and place it to the task editor"

Screenshot (Dispatcher → Plan → Library, ru, dark): cards "Лестница", "Задние мусорки" with + ✎ 🗑 on the meta row.

## Decision (dispatcher)

- Card: only + and ✎ remain.
- Editor (`TemplateDialog`, edit mode only, not for `kind === 'cleaning'`): a ghost trash icon on the far left of the footer,
  like the Rooms editor (`RoomCard.tsx:268-286`: `mr-auto text-fg-muted hover:text-danger`), then Cancel / Save.
- Same confirm dialog as now (`Library.tsx:51-58`); on confirm, remove and close the editor; on cancel, the editor stays open.

## Evidence

- `client/src/pages/team/Library.tsx:178-188`: the trash button on the card; `:51-58` the `remove` confirm.
- `client/src/pages/team/TemplateDialog.tsx:115-124`: footer has only Cancel / Save.

## Expected

As the decision. New-task dialog: no trash. Existing `tx.remove(title)` aria-label/title text reused, no new strings.

## Plan

`ui`: move the confirm + `removeTemplate` into `TemplateDialog` (or pass `onRemove` from Library); drop the card button and the unused `Trash2` import.

## Tests first

- `client/src/pages/team/Library.test.tsx`:
  - "a library card has no delete button"
  - "the task editor's trash asks to confirm, removes the task and closes"
  - "the new-task editor and the General cleaning editor have no trash button"
- Update any existing test that deleted via the card.

## Files likely touched

`client/src/pages/team/Library.tsx`, `TemplateDialog.tsx`, `Library.test.tsx`.

## Docs to update

`docs/behaviour.md` (Dispatcher/Library card buttons line, if it lists them) · or none.

## Manual check

Dispatcher → Plan → Library: cards show + ✎ only; ✎ → trash at bottom left → confirm → task gone, dialog closed; "New task" has no trash.

## Resolution

Delete moved from the Library card into `TemplateDialog` (edit mode, not General cleaning): ghost trash far left of the footer, same confirm, then removes and closes; cancel keeps the editor open.
Library.tsx lost the button, `remove` and `Trash2`. No new strings (`tx.remove`).
Tests: Library.test.tsx (card has no delete; editor trash confirm/cancel/remove/close; none in new-task or General cleaning editor; old edit-and-delete test now goes via the editor), failed first. Board.test.tsx 'built-in task has no Delete' adjusted.
