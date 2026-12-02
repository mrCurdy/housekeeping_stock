# 025 — Day column: identical tasks as one card with an adjustable quantity

| Type   | Severity | Area | Size | Status | Depends on | Reported                      |
| ------ | -------- | ---- | ---- | ------ | ---------- | ----------------------------- |
| change | P1       | ui   | M    | fixed  | 022        | user 2026-12-02 (manual test) |

**Kickoff:** `Fix issue 025 (docs/issues/025-day-quantity-stepper.md) using the fix-issue skill.`

## Problem / request

Manual test, desktop Plan tab. The user: "I do not see the multiply task option. So I can 10 times add a card for cleaning, but I want
to adjust the number." 022's quantity popover hides behind a small ghost calendar icon (`AddToDay.tsx:38-50`, `size="icon-sm"`) between
✎ and 🗑 on each library card, and dragging (what the user does) adds one copy. The user wants to drop a task into Day once and then set
**how many** on the card itself.

## Evidence

- `client/src/pages/team/AddToDay.tsx` (popover, `addDayTasks` mutation with `count`), `Library.tsx:133`.
- `client/src/pages/team/DayColumn.tsx` (unassigned list, totals footer), `TaskCard.tsx` (⋮ menu incl. "Add another"),
  `Board.tsx` (drops), `context/stock/mutations.ts` (`addDayTasks`, `removeDayTask`, `moveDayTask`), `shared/src/team.ts` (`placeDayTask`).
- `POST /team/days/:date/tasks` with `count` (022); `DELETE /team/days/:date/tasks/:id`.

## Expected

- **Grouping (display only, Day column):** unassigned tasks of the day that are copies of the same template with the same title, minutes,
  points and special flag show as **one card** with a quantity badge and a stepper: `Room check-in cleaning · 35 min · ×10 [−] [10] [+]`.
  The group sits where its first copy is. Stored data stays one row per copy (no new field, no migration).
- **Stepper:** + adds one copy (`addDayTasks` count 1, placed after the group's last copy); − removes the **last** copy of the group
  (no confirm; at 1 the − becomes the delete with the usual confirm); typing a number sets it (adds or removes the difference;
  1–50; Enter/blur applies). Optimistic like the others; the totals footer follows.
- **Dragging a group card** to an employee tab or panel moves **one** copy (the first) and the count drops by one, so the admin hands out
  cleanings one by one. The ⋮ menu on a group adds "Assign all to <name>" next to "Assign to <name>" (one).
- Single copies look as now (no badge, but the stepper is there with 1 so the admin can raise it).
- Employee panels are **not** grouped (each copy is a separate job to tick).
- Library: make "Add to day" a visible small text button "+ Day" (instead of the ghost icon) that opens the same quantity popover.
- Texts in en/et/ru ("×{n}", "Assign all to {name}", "+ Day", stepper aria-labels).

## Plan

1. Pure `groupDayTasks(tasks)` in `client/src/pages/team/` (or shared if the server needs it — it doesn't): key = templateId + title +
   minutes + points + special; returns groups in first-copy order with the copy ids.
2. `DayColumn` renders groups; new `TaskGroupCard.tsx` (reuses `TaskCard` parts) with the stepper; drag payload = the first copy's id.
3. Mutations: reuse `addDayTasks`/`removeDayTask`/`moveDayTask`; a small `setGroupCount(date, group, n)` helper in the page.
4. Library button text change.

## Tests first

- `client/src/pages/team/groupDayTasks.test.ts`: "copies of one template group; a different title or minutes doesn't".
- `client/src/pages/team/Board.test.tsx`: "ten copies show as one card ×10"; "+ sends POST count 1, − sends DELETE of the last copy";
  "typing 4 on ×10 deletes six copies"; "dragging the group to an employee moves one copy, the badge shows ×9";
  "Assign all to Maria moves every copy"; "the Day footer total follows the count".
- `client/src/pages/team/Library.test.tsx`: the "+ Day" button opens the quantity popover.

## Files likely touched

- `client/src/pages/team/{DayColumn,TaskCard,Board,Library,AddToDay}.tsx`, new `TaskGroupCard.tsx`, `groupDayTasks.ts`, `i18n/*`, tests

## Docs to update

`docs/behaviour.md` `/team` Plan tab (grouping, stepper, drag moves one); `docs/structure.md`; `ui` skill "Page files".

## Manual check

Desktop Plan: drag "Room check-in cleaning" into Day once, press + until ×10 (or type 10); the Day total shows 5 h 50 min; drag the card
to Anna three times → Anna has three, the card shows ×7; − twice → ×5; ⋮ → Assign all to Maria. "+ Day" on a library card is visible.

## Resolution

Fixed. `groupDayTasks.ts` groups the Day column's unassigned copies (display only); `DayColumn` renders one
`TaskGroupCard` per group: `TaskCard` (new optional `copies` + `children`) with a ×n badge from 2 and a − [n] + stepper.

- → `addDayTasks` count 1 after the group's last copy; − → `removeDayTask` of the last copy (at 1 a `useConfirm`);
  typing 1–50 + Enter/blur adds or removes the difference. Dragging the card carries the first copy's id. The ⋮ menu on a
  group adds "Assign all to <name>", "Add another" goes after the last copy, "Remove all from day" (confirmed) replaces
  "Remove from day". Library: the ghost calendar icon is now a visible outline "+ Day" text button (same aria label and
  popover). Texts in en/et/ru.

Tests (all seen failing first): `groupDayTasks.test.ts` (2), `Board.test.tsx` "Day column groups identical copies" (6:
×10 card, + / −, typing 4, drag moves one, Assign all, footer total), `Library.test.tsx` "+ Day" opens the popover; the
×3 test now expects one card ×3.

Differences from the plan:

- The group key also includes the done state, so a ticked copy stays a card of its own (the tick on a group card ticks
  the first copy, which then splits off).
- The server's `count` limit stays 20; typing more than 20 extra copies sends several `POST`s of at most 20.
- - (and raising the typed number) is disabled when the template is gone, like "Add another".
- On a group, the menu's remove removes all copies, with a confirm.
