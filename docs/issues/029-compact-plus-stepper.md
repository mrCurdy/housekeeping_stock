# 029 — Compact "+": library adds one at once; cards show only "+" until there are several

| Type   | Severity | Area | Size | Status | Depends on | Reported                      |
| ------ | -------- | ---- | ---- | ------ | ---------- | ----------------------------- |
| change | P1       | ui   | S    | open   | 027        | user 2026-12-02 (manual test) |

**Kickoff:** `Fix issue 029 (docs/issues/029-compact-plus-stepper.md) using the fix-issue skill.`

## Problem / request

Manual test, desktop Plan tab (two screenshots the user sent; not kept). Confirmed by the user on 2026-12-02:

1. **Library cards:** replace the "+ Day" button (022/025, opens a "How many?" popover) with a plain **"+"** that adds **one** copy to
   the Day at once, with no popover.
2. **Day column cards:** a card with quantity 1 shows only a **"+"**, in the card's **bottom-right corner, below the ⋮ menu**.
   The "−" and the number field appear only after "+" is pressed, or when the card has more than one copy. The stepper stays in the
   bottom-right corner.
3. **Employee cards** (028's member stepper): the same look and rule.
4. **"−" stops at 1** (it never deletes or unassigns the last copy). Removing a task stays in the ⋮ menu (Remove from day / Unassign).
   On employee cards the minimum is max(1, done copies).

## Evidence

- `client/src/pages/team/AddToDay.tsx` (the "+ Day" button + popover), `Library.tsx:133`.
- `client/src/pages/team/TaskGroupCard.tsx` (Day stepper from 025; `member` mode from 028; − at 1 currently confirms and removes),
  `TaskCard.tsx` (⋮ menu, layout), `MemberPanel.tsx`, `client/src/lib/taskGroups.ts` (`planStepper`, `STEPPER_MAX`).

## Expected

- Library: icon button "+" (`aria-label` "Add {title} to the day"), one `addDayTasks` count 1. Delete `AddToDay.tsx` and its now-unused
  texts (`howMany`, `addCount`, `fewer`/`more` if unused elsewhere — grep first). Dragging still works as now.
- Day and employee cards: bottom-right corner, under ⋮: at count 1 only "+"; at count ≥ 2 (or right after a "+" press) "− [n] +".
  After "+" turns 1 into 2 the full stepper shows; going back down to 1 with "−" hides "−" and the field again (only "+").
- "−" disabled at 1 (employee: at max(1, done)); typing a number below that is clamped to it.
- Totals, tab labels and load bars behave as now.
- Texts in en/et/ru only if new aria-labels are needed.

## Plan

1. `TaskGroupCard`: compact mode (only "+") when count = 1; move the stepper into the card's bottom-right; clamp at 1.
2. `planStepper` / Day stepper minimum 1 (+ tests); member min max(1, done).
3. Library "+" button, remove `AddToDay`.

## Tests first

- `client/src/pages/team/Board.test.tsx`: "a single Day card shows only +"; "+ adds a copy and then − and the number appear";
  "− stops at 1 (disabled), no DELETE"; "employee card at 1 shows only +; − stops at 1".
- `client/src/pages/team/Library.test.tsx`: "+ on a library card adds one copy at once (POST without count), no popover".
- `client/src/lib/taskGroups.test.ts`: "member target is clamped to at least 1".

## Files likely touched

- `client/src/pages/team/{TaskGroupCard,TaskCard,Library,MemberPanel}.tsx`, `AddToDay.tsx` (delete), `client/src/lib/taskGroups.ts`, `i18n/*`, tests

## Docs to update

`docs/behaviour.md` `/team` Plan tab (library "+", compact stepper, − stops at 1); `docs/structure.md` (AddToDay gone); `ui` skill "Page files".

## Manual check

Desktop Plan: "+" on a library card adds one to Day at once. A single Day card shows only "+" bottom-right under ⋮; press it → "− 2 +";
"−" back to 1 → only "+" again; "−" never removes. Same on an employee card (from Maria's tab).

## Resolution

_(filled by the fixer)_
