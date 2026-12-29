# 156 — Filters, sorting, tabs, lists and folds move instead of jumping

| Type   | Severity | Area | Size | Status | Depends on    | Reported        |
| ------ | -------- | ---- | ---- | ------ | ------------- | --------------- |
| change | P2       | ui   | M    | fixed  | 152, 153, 170 | user 2026-12-28 |

**Kickoff:** `Fix issue 156 (docs/issues/156-filter-sort-list-animation.md) using the fix-issue skill.`

## Problem / request

The user's words, translated:

> Spread the animation to all actions of the menu: filters, sorting, paging (horizontal scroll), opening
> windows. Nothing should just appear and disappear. I want the interface as lively as possible.

This issue: what happens inside a page. Windows, menus and toasts are 157, horizontal day paging 158.

## Evidence

- `client/src/pages/rooms/RoomMorph.tsx`: only the room tiles and unit cards travel (#170)
- `client/src/components/ui/Tabs.tsx`: another tab's content and the active mark jump
- `client/src/pages/checklist/TaskList.tsx`, `stock/OverviewCard.tsx`: opened panels only fade in, the rest jumps

## Expected

- Filter, sort, search, add, remove, reorder, fold: items travel, new ones grow in, gone ones shrink out.
- The mark of tabs and toggles flows to the chosen one; a tab's content morphs like a page (#152).
- Desktop full, phone lighter, reduced motion instant. Typing, taps and drag and drop are never blocked.
- Long lists: only what is visible moves.

## Plan

1. ui: `lib/flow.ts`, one watcher for the whole page, owned by `PageMorph`, instead of code per page.
2. ui: `TabMorph` in `Tabs`, reusing `takeShot`/`playMorph`.
3. ui: marks where the structure is not enough (folds, rows that move to another list).

## Tests first

- `client/src/lib/flow.test.ts`: travel, come, go, card size, another list, drop, native drag, mark, quiet
- `client/src/components/layout/AppShell.test.tsx`: a tab morphs only its panel

## Files likely touched

- the above, `lib/morphDom.ts`, `RoomMorph.tsx`, `DragGrip.tsx`, `styles/index.css`

## Docs to update

`docs/behaviour.md` (Pages), `docs/structure.md`, skill `ui`.

## Manual check

- Rooms, General cleaning: level, sort, hide green, view; the dark mark flows between the buttons.
- Rooms and Dispatcher tabs, the member tabs; library search, assign with the arrow, drag and drop.
- Checklist: open instructions, add, remove and drag a task, also into another group. Stock: add and
  remove an item, open an Overview row, drag a card. The same on a phone; reduced motion.

## Resolution

- As planned. A `MutationObserver` compares the places before and after each change, before the paint.
- Decisions: the soft gooey outline is only on tab panels; lists and marks stretch without the filter, to
  stay smooth. A tab switch now morphs (the #152 test that said it doesn't was changed). My day keeps its
  own card slide (`useFlip`). A resize moves nothing except the room tiles (#170).
- `SidePanel` measures its content's own height, so a shape on its way doesn't leave a soft edge (its
  test mocks `offsetHeight` instead of `scrollHeight`).
- Tests: `flow.test.ts` (8), the tab case in `AppShell.test.tsx` (seen failing without the change).
  Checked in headless Chromium at 1280 and 390 px, also a drag, fast typing and reduced motion.
