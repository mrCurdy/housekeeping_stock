# 063 — One shared DragGrip component for the drag handles

| Type   | Severity | Area | Size | Status | Depends on | Reported        |
| ------ | -------- | ---- | ---- | ------ | ---------- | --------------- |
| change | P2       | ui   | S    | fixed  | 062        | user 2026-12-05 |

**Kickoff:** `Fix issue 063 (docs/issues/063-shared-drag-grip.md) using the fix-issue skill.`

## Problem / request

> "fix all of them, except nessesary."

The drag handle (a `GripVertical` button with `cursor-grab`) is styled in six places: a `GRIP` constant
exported from a page file and three copies of the same long class list.

## Evidence

- `pages/settings/UnitGroups.tsx:13` exports `GRIP` (h-9), imported by `settings/MasterList.tsx:8` and `team/Profiles.tsx:38`.
- Own copies: `pages/Checklist.tsx:60` and `pages/Stock.tsx:57` (identical: `-my-1 -ml-3 h-8`), `pages/checklist/TaskList.tsx:129` (`-mr-2 h-11`).

## Expected

- `components/ui/DragGrip.tsx` (exported from `components/ui/index.ts`): a `type="button"` with the shared classes
  (`focus-ring flex w-7 shrink-0 cursor-grab touch-none items-center justify-center rounded-md text-fg-muted select-none hover:text-fg`,
  default height h-9), the `GripVertical` icon, `dragging` → `cursor-grabbing`, `className` for position/height, and every other button prop passed through
  (`title`, `aria-label`, `data-*`, the drag-sort `handleProps`).
- All six handles use it; `GRIP` is gone. Same look and behaviour.

## Plan

1. `ui`: add `DragGrip`, swap the six call sites, delete `GRIP` and the unused `GripVertical` imports.
2. Docs: add `DragGrip` to the UI kit table in `.claude/skills/ui/SKILL.md` and to `docs/structure.md`'s file map if it lists `components/ui`.

## Tests first

- `client/src/components/ui/ui.test.tsx`: "DragGrip is a labelled button that shows grabbing while dragging".
- `client/src/designTokens.test.ts` (from 062): "cursor-grab is only styled in DragGrip".
- The existing drag tests (Checklist, Stock, UnitGroups, MasterList, Profiles) stay green.

## Files likely touched

`components/ui/{DragGrip,index}.ts(x)`, `pages/{Checklist,Stock}.tsx`, `pages/checklist/TaskList.tsx`, `pages/settings/{UnitGroups,MasterList}.tsx`,
`pages/team/Profiles.tsx`, tests, `.claude/skills/ui/SKILL.md`, `docs/structure.md`.

## Docs to update

skill `ui` (UI kit table), `docs/structure.md` (if it lists the kit).

## Manual check

Drag a Stock card, a checklist group and a task, a unit (Settings), a member (Team → Profiles): same handle look, grabbing cursor while dragging.

## Resolution

Added `components/ui/DragGrip.tsx` (exported from the barrel); the six handles use it, `GRIP` is gone.
Tests: `DragGrip` case in `ui.test.tsx`; "cursor-grab is only styled in DragGrip" in `designTokens.test.ts` (failed first on the six copies).
Decision: the test also skips `team/TaskCard.tsx` and `team/Library.tsx`, whose draggable cards (not grips) legitimately use `cursor-grab`.
