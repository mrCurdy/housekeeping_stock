# 026 — Employee side: identical tasks as one card with "1/12 done"

| Type   | Severity | Area | Size | Status | Depends on | Reported                      |
| ------ | -------- | ---- | ---- | ------ | ---------- | ----------------------------- |
| change | P1       | ui   | M    | fixed  | 025        | user 2026-12-02 (manual test) |

**Kickoff:** `Fix issue 026 (docs/issues/026-grouped-cards-for-employees.md) using the fix-issue skill.`

## Problem / request

The user, after asking for 025 (grouped copies with a quantity in the admin's Day column): "On the Employee side I want it to show
1/12 done and a same card." So when a member has several copies of the same task (e.g. 12 × Room check-in cleaning), they see **one
card** with progress "1/12 done" instead of 12 cards — on **My day** (phone) and in that member's tab/panel on the admin board.
This replaces 025's line "Employee panels are not grouped".

## Evidence

- 025's grouping helper (`client/src/pages/team/groupDayTasks.ts`, key = templateId + title + minutes + points + special) and `TaskGroupCard.tsx`.
- My day: `client/src/pages/MyDay.tsx`, `pages/myday/{TaskCard,order,useFlip,StarFlight,useMyDay,motionTiming}.ts(x)`
  (021: open first, done after, card slides; effects in a fixed overlay layer; 023: big "+N", level-up overlay).
- Admin: `client/src/pages/team/{MemberPanel,MemberTabs,TaskCard}.tsx`.
- Server stays one row per copy: `PUT /me/tasks/:id/done`, admin `PUT /team/days/:date/tasks/:id/done`.

## Expected

**My day (phone):**

- Copies of one template assigned to the member that day show as one card: title, "35 min each", points each, ⭐ if special, and
  **"1/12 done"** with a small segmented bar (12 segments, done ones filled).
- **Done** ticks the **next open copy** (one request per tap, its own "+N" float / star flight / level-up as now). **Undo** unticks the
  **last done copy**. When all copies are done the card reads "12/12 done ✓" and only then slides to the done part of the list (021).
- The day progress bar and scores are unchanged (they already count copies).
- Single tasks look as now. Move the grouping helper to `shared/src/team.ts` (or a shared client lib) so both sides use one rule.

**Admin board, member panel:** the same grouping: "Room check-in cleaning · ×12 · 1/12 done", tick ticks the next copy, ⋮ menu keeps
Unassign (one copy, the last open one; plus "Unassign all"), Remove from day (one) and Add another. Dragging the group card back to Day
or to another employee moves one copy (like 025). The tab label totals stay per copy.

- Texts in en/et/ru ("{done}/{total} done", "each", "Unassign all").
- Reduced motion as now.

## Plan

1. Move/extend the grouping helper (with `done` count and next-open / last-done ids) + tests.
2. My day: group cards in `order.ts` (a group is "done" only when all copies are), `TaskCard` group mode; Done/Undo pick the right copy id.
3. Admin `MemberPanel` uses `TaskGroupCard` in member mode.

## Tests first

- grouping helper: "done count, next open copy and last done copy".
- `client/src/pages/MyDay.test.tsx`: "twelve copies show one card 0/12 done"; "Done ticks one copy → 1/12 and sends PUT for the first open id";
  "Undo unticks the last done copy"; "the card moves to the done part only at 12/12".
- `client/src/pages/team/Board.test.tsx`: "member panel groups copies with 1/12 done"; "dragging the member's group to Day moves one copy";
  "Unassign all moves every copy back to Day".

## Files likely touched

- `shared/src/team.ts` (or `client/src/lib/`), `client/src/pages/team/{groupDayTasks,TaskGroupCard,MemberPanel}.ts(x)`,
  `client/src/pages/MyDay.tsx`, `pages/myday/{TaskCard,order,useMyDay}.ts(x)`, `i18n/*`, tests

## Docs to update

`docs/behaviour.md` `/my-day` and `/team` member panel (grouping); `ui` skill "Page files"; `docs/structure.md` if the helper moves.

## Manual check

Desktop: give Maria 12 × Room check-in cleaning (025's stepper + Assign all). Her tab shows one card ×12, 0/12 done.
Phone as Maria: one card "0/12 done"; tap Done three times → 3/12 with three "+35" floats; Undo → 2/12; finish all → 12/12 ✓ and it slides down.

## Resolution

- The grouping helper moved from `pages/team/groupDayTasks.ts` to `client/src/lib/taskGroups.ts` (a shared client lib, not
  `shared/`: only the client uses it): `groupDayTasks` (Day column, unchanged: done state splits), `groupMemberTasks` (done and
  open copies together) and `groupStatus` (done/total, `nextOpen`, `lastOpen`, `lastDone` = latest `doneAt`).
- My day: `order.ts` `myDayOrder` → `myDayGroups` (a group is open while any copy is; done groups by their latest `doneAt`).
  `myday/TaskCard` takes `copies`: "35 min each · 35 points each", "1/12 done" (✓ at 12/12) and a segmented bar; while partly
  done it shows Undo beside Done. `MyDay.tsx` sends Done for `nextOpen` and Undo for `lastDone`; floats/star/level-up per tap as before.
- Admin: `MemberPanel` groups with `groupMemberTasks` and renders `TaskCard` with `copies` (no stepper, so `TaskGroupCard` is
  not used there). A member group shows "1/12 done"; the tick ticks the next open copy (unticks the latest done one when all
  are done); drag, "Assign to", "Unassign" and "Remove from day" take one copy, the **last open one** (else the last);
  "Assign all to" and "Unassign all" act on every copy. "Remove all from day" stays Day-only.
- Texts: `myDay.each`, `myDay.groupDone`, `team.plan.unassignAll` in en/et/ru.
- Tests: `lib/taskGroups.test.ts` (done and open stay together; done count, next open, last done), `myday/order.test.ts`
  (group done only when all copies are), `MyDay.test.tsx` (4 from the plan), `Board.test.tsx` (3 from the plan, plus the tick
  on the group); all failed first. "Add another copies the task right after it" now expects one ×2 card in Anna's panel.
