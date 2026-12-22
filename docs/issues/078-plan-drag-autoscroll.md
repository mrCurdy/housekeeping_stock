# 078 — Plan: scroll while dragging a task (columns and window)

| Type    | Severity | Area | Size | Status | Depends on | Reported        |
| ------- | -------- | ---- | ---- | ------ | ---------- | --------------- |
| feature | P2       | ui   | M    | fixed  | –          | user 2026-12-06 |

**Kickoff:** `Fix issue 078 (docs/issues/078-plan-drag-autoscroll.md) using the fix-issue skill.`

## Problem / request

> "allow scroling the window while dragging. or it is hard to place the task in to the requred order"

Dispatcher → Plan: dragging a library/day/member card (native HTML5 drag, `TEMPLATE_DRAG`/`TASK_DRAG`) doesn't
scroll, so a drop below/above the visible part of a long list is impossible.

## Decision (dispatcher)

- While a board drag is in progress (`dragover` carrying `BOARD_DRAGS`), the pointer near the top/bottom edge
  (~48 px) of the scroll container under it scrolls that container; near the window edge it scrolls the window
  (phones: the stacked layout scrolls the page). Speed grows closer to the edge; stops on drop/dragend/leave.
- Mouse wheel during the drag must not be blocked (keep working where the browser allows it).
- One small hook (e.g. `pages/team/useDragAutoScroll.ts`, rAF loop, no library) used once by the Plan board,
  covering Library, Day and member panel `CardBody` (`overflow-y-auto`).

## Evidence

- `client/src/pages/team/Library.tsx:96`, `DayColumn.tsx:154`, `MemberPanel.tsx:77`: the scrolling `CardBody`s.
- `client/src/lib/useDragSort.ts:19,80-81`: the pointer-drag lists already scroll the window near edges (pattern to mirror; that hook is not used by the HTML5 board).
- `client/src/pages/team/useDropTarget.ts`: drop targets stop propagation of dragover → listen on `document` in capture phase.

## Tests first

- `client/src/pages/team/useDragAutoScroll.test.ts` (fake timers / rAF, stubbed rects):
  - "a board dragover near a column's bottom edge scrolls that column down; near the top scrolls up"
  - "near the window edge with no scrollable column under it scrolls the window"
  - "stops on drop / dragend; ignores drags without board data"

## Files likely touched

New `client/src/pages/team/useDragAutoScroll.ts` (+ test), `PlanBoard.tsx` or `Board.tsx`.

## Docs to update

`docs/structure.md` (new file) · `docs/behaviour.md` Plan line ("dragging near an edge scrolls the column / page").

## Manual check

Plan with a long Day list and a long member list: drag a library card to the bottom of the Day and between the last
member tasks; same on a phone width (page scrolls).

## Resolution

- New `client/src/pages/team/useDragAutoScroll.ts`, called once in `PlanBoard`: a document capture-phase `dragover` listener (board drags only) drives a rAF loop; near (48 px) a scrolling ancestor's top/bottom edge it scrolls that column, else near the window edge the window; speed grows to 16 px/frame at the edge.
- Stops on drop/dragend, or 250 ms without dragover (pointer left the window). Never calls preventDefault/stopPropagation, so the Library drop target (#075) and the other targets are untouched; the wheel isn't intercepted.
- A column already at its end falls through to the window.
- Tests: `useDragAutoScroll.test.ts` (column down/up, window, stop on drop/dragend, ignores non-board drags, doesn't cancel dragover); failed first (missing module).
