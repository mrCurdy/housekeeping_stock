# 075 — Plan: drag a day task onto the Library to remove it from the day

| Type    | Severity | Area | Size | Status | Depends on | Reported        |
| ------- | -------- | ---- | ---- | ------ | ---------- | --------------- |
| feature | P2       | ui   | M    | fixed  | 074        | user 2026-12-06 |

**Kickoff:** `Fix issue 075 (docs/issues/075-drag-task-to-library-removes.md) using the fix-issue skill.`

## Problem / request

> "Make tasks for day draggable to Library, so i can remove them from todays schedule"

Admin, Dispatcher → Plan. Today a day task leaves the day only via ⋮ "Remove from day" / "Remove all".

## Decision (dispatcher)

- The whole Library card (`Library.tsx`, list + empty/search state) is a drop target for `TASK_DRAG`
  (from the Day column and from member panels alike), highlighted while a task hovers it (`useDropTarget`).
- Drop removes the dragged **open** copies from the day (`removeDayTask` per id). Done copies are never
  removed by a drop (a fully done card dropped there does nothing).
- Same confirm rules as the ⋮ menu (`TaskCard.tsx:79-85`): one copy → no confirm; several → the
  existing `removeAllTitle(n, title)` confirm. No new strings unless a hint is needed (then en/et/ru).
- Template drags (`TEMPLATE_DRAG`) on the Library keep reordering as now; a task drop never reorders.

## Evidence

- `client/src/pages/team/TaskCard.tsx:121-126`: drag payload = comma-joined open copy ids (or the done one).
- `client/src/pages/team/Board.tsx:36-52`: how Day/member drops parse `TASK_DRAG`.
- `client/src/pages/team/Library.tsx:16-18, 94-107`: Library only knows `TEMPLATE_DRAG` (card reorder).
- `client/src/pages/team/useDropTarget.ts`: innermost target wins (stopPropagation) → library cards must
  let a `TASK_DRAG` bubble to the list-level target (their own handlers only take `TEMPLATE_DRAG`).

## Tests first

- `client/src/pages/team/Library.test.tsx` (or `Board.test.tsx`, whichever renders both):
  - "dropping a one-copy day task on the Library removes it from the day without a confirm"
  - "dropping a group card on the Library asks to confirm, then removes every open copy; done copies stay"
  - "dropping a template card on another library card still reorders, not removes"

## Files likely touched

`client/src/pages/team/Library.tsx`, maybe `Board.tsx`/`PlanBoard.tsx` (pass the remove handler), tests.

## Docs to update

`docs/behaviour.md` Plan → Library line: "a day task dropped here leaves the day".

## Manual check

Plan: drag a Day task onto the Library → gone; drag a ×3 group from a member tab → confirm → gone (done copy stays);
library cards still reorder by drag.

## Resolution

- `Library.tsx`: the whole Library card is a `useDropTarget([TASK_DRAG])` (red ring while hovered);
  a drop removes the dragged ids that are still open (`removeDayTask`), several → `removeAllTitle` confirm.
- Library cards' own handlers ignore `TASK_DRAG`, so it bubbles to the card; template drags still reorder.
- Tests: 4 in `Board.test.tsx` (#075 describe), seen failing first.
