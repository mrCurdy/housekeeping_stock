# 059 — Task dialog: remove the ↑/↓ reorder buttons

| Type   | Severity | Area      | Size | Status | Depends on | Reported        |
| ------ | -------- | --------- | ---- | ------ | ---------- | --------------- |
| change | P2       | ui · i18n | S    | fixed  | –          | user 2026-12-03 |

**Kickoff:** `Fix issue 059 (docs/issues/059-no-arrows-in-task-dialog.md) using the fix-issue skill.`

## Problem / request

> "remove those up down arrows. they are not needed"

Screenshot (Team → Plan, library task edit dialog, light): footer has ↑ ↓ on the left, Cancel/Save on the right.

## Evidence

- `client/src/pages/team/TemplateDialog.tsx:110-133`: the ↑/↓ buttons (`moveTemplate`), `ArrowUp/ArrowDown` import (`:2`).
- `client/src/i18n/en.ts:689-690` (team `moveUp`/`moveDown`, + et/ru): used only by this dialog (the checklist's `moveUp` at `:262` is a different key, keep it).
- `docs/behaviour.md:142`: "Reorder by drag or ↑/↓".

## Expected

- The dialog footer has only Cancel and Save. Library order changes by drag only.
- Unused code goes too: the team `moveUp`/`moveDown` keys (en/et/ru), and `moveTemplate`/`index` in the dialog if nothing else needs them.

## Plan

1. `ui`: remove the buttons and the unused props/vars; `i18n`: remove the two team keys in all three files.
2. Update tests that click "Move up/down" in the task dialog (`grep -n "Move up\|Move down" client/src/pages/team/*.test.tsx`).
3. `docs/behaviour.md:142` → "Reorder by drag".

## Tests first

- `client/src/pages/team/Library.test.tsx`: "the task dialog has no Move up/Move down buttons".

## Files likely touched

- `client/src/pages/team/TemplateDialog.tsx`, `client/src/i18n/{en,et,ru}.ts`, `Library.test.tsx`, `docs/behaviour.md`

## Docs to update

`docs/behaviour.md` (Library line).

## Manual check

Plan → ✎ on a library task: footer only Cancel / Save; dragging library cards still reorders.

## Resolution

Removed the ↑/↓ buttons, `moveTemplate`/`index`/`templates` and the lucide import from `TemplateDialog.tsx`; removed the team `moveUp`/`moveDown` keys in en/et/ru (checklist keys kept); `behaviour.md` says "Reorder by drag".
Test: `Library.test.tsx` "the task dialog has no Move up/Move down buttons" (failed first).
