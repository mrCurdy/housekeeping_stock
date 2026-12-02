# 028 — Employee window: quantity stepper that takes copies from the Day pool

| Type   | Severity | Area | Size | Status | Depends on | Reported                      |
| ------ | -------- | ---- | ---- | ------ | ---------- | ----------------------------- |
| change | P1       | ui   | M    | fixed  | 026        | user 2026-12-02 (manual test) |

**Kickoff:** `Fix issue 028 (docs/issues/028-employee-stepper-moves-from-day.md) using the fix-issue skill.`

## Problem / request

The user, on the admin Plan board: "you made the number adjuster on the daily schedule (Day column, issue 025); make the same on the
employee window, and if the admin adds room cleaning to the employee, then the daily number decreases."
So the employee panel's grouped card (026: "×12 · 1/12 done") gets the same − [n] + stepper, and the stepper **moves copies between the
Day pool and the employee** instead of creating/deleting them.

## Evidence

- 025: `client/src/pages/team/TaskGroupCard.tsx` (stepper: + adds via `addDayTasks`, − removes the last copy, typing sets the count),
  `DayColumn.tsx`. 026 moved grouping to `client/src/lib/taskGroups.ts` (`groupDayTasks`, `groupMemberTasks`, `groupStatus`), and `MemberPanel` renders groups with `TaskCard` + `copies` (no stepper yet).
- 026 (runs first): member panel groups copies incl. done ones ("N/M done"), group ⋮ menu (Unassign / Unassign all / Remove / Add another),
  the grouping helper extended for done + open copies.
- Mutations: `moveDayTask(date, id, memberId | null, index?)`, `addDayTasks`, `removeDayTask` (`client/src/context/stock/mutations.ts`).

## Expected

On the employee panel's group card (and single cards, count 1), a − [n] + stepper:

- **+**: if the Day pool has an unassigned copy of the same task (same group key as 025), **move** one of them to this employee
  (Day ×10 → ×9, employee ×2 → ×3). If the pool has none, **create** a new copy assigned to the employee (`addDayTasks` count 1 with
  `memberId`), and the Day count stays 0.
- **−**: move this employee's **last open** copy back to the Day pool (Day count +1). Done copies are never moved by the stepper;
  the minimum is the number of done copies (− disabled there). At 0 open and 0 done the card disappears (all back in Day).
- **Typing n**: moves (or creates) the difference the same way, in one go (several requests are fine), min = done copies, max 50.
- Optimistic like the others; Day footer total, tab label "planned / scheduled" and load bar follow at once.
- Day column stepper (025) is unchanged (it creates/deletes; it's the pool).
- Texts in en/et/ru for aria-labels ("More for {name}", "Fewer for {name}") if new.

## Plan

1. Pure helper (in `client/src/lib/taskGroups.ts`): `planStepper(groupInPool, groupOfMember, target)` → list of `{ move id → member | pool }` and
   `create` count; unit tests.
2. `TaskGroupCard` member mode uses it; reuse existing mutations.

## Tests first

- helper: "+ takes from the pool first, creates when the pool is empty"; "− returns the last open copy"; "target below done count is clamped".
- `client/src/pages/team/Board.test.tsx`: "+ on Maria's card moves a copy from Day: Day ×10 → ×9, Maria ×1 → ×2"; "− returns one to Day";
  "+ with an empty pool creates a copy for Maria (POST with memberId)"; "typing 5 moves four from Day".

## Files likely touched

- `client/src/pages/team/{TaskGroupCard,MemberPanel,TaskCard}.tsx`, `client/src/lib/taskGroups.ts`, new helper + tests, `i18n/*`

## Docs to update

`docs/behaviour.md` `/team` Plan tab (employee stepper moves from/to the pool); `ui` skill "Page files".

## Manual check

Desktop Plan: Day has Room check-in cleaning ×10; on Maria's tab press + three times → Maria ×3, Day ×7; − once → Maria ×2, Day ×8;
type 6 → Maria ×6, Day ×4; with Day at ×0, + creates a new one for Maria. Tab labels and totals follow.

## Resolution

- `client/src/lib/taskGroups.ts`: `poolCopiesOf(tasks, task)` (the Day's open unassigned copies of the same job), `planStepper(pool, group, target)` → `{ toMember, toPool, create }` (pool first, its last copies; − returns the last open copies; clamped to [done, 50]), `STEPPER_MAX`.
- `TaskGroupCard` got a `member` mode (− [n] + moves via `moveDayTask`, creates via `addDayTasks(…, memberId)` only when the pool is empty; − disabled at the done count; typing 0 allowed when nothing is done, the card then goes); `MemberPanel` renders its groups with it. The Day column stepper is unchanged.
- New aria texts `oneMoreFor` / `oneFewerFor` / `countFor` (title + name) in en/et/ru, so the Day and member steppers are told apart.
- Tests: `taskGroups.test.ts` (4: pool copies, + pool first / create, − last open, clamping) and `Board.test.tsx` "member stepper moves copies from and to the Day pool" (4: + moves c10 from Day ×10 → ×9, − returns one to Day without DELETE, + with an empty pool POSTs with `memberId`, typing 5 moves four and the tab label follows). All failed first (missing helpers / buttons).
- Decision: without the template + still takes copies from the pool (max = count + pool), it only can't create.
