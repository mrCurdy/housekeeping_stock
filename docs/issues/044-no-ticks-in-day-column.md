# 044 — Board: no done ticks (Day column and employee panels)

| Type   | Severity | Area | Size | Status | Depends on | Reported                      |
| ------ | -------- | ---- | ---- | ------ | ---------- | ----------------------------- |
| change | P2       | ui   | S    | fixed  | –          | user 2026-12-02 (manual test) |

## Problem / request

The user: "On the daily column remove checkpoints. Do not use them here." The Day column's cards (unassigned pool) show the done
`Checkbox`; ticking is for the employee's tasks, not the pool.

## Evidence

- `client/src/pages/team/TaskCard.tsx:132` `<Checkbox checked={status.allDone} onChange={…tick…}>` — rendered for every board card
  (Day column via `TaskGroupCard`/`DayColumn.tsx`, and member panels via `MemberPanel.tsx`).

## Expected

- **Update (user, same day): "remove it from employee as well".** No board card has a checkbox: neither the Day column nor the member
  panels. Remove the `Checkbox` and the board's tick path (`tick`, the admin done mutation if nothing else uses it — keep the server route
  `PUT /team/days/:date/tasks/:id/done`, it is tested and harmless). Done is ticked only by the employee on My day.
- Member panel cards still show their progress ("×12 · 3/12 done", done tint).
- The grey "assigned" cards keep their small "✓ n done" text (information, not a tick).
- A pool task that is already done (ticked earlier) still shows its done tint.

## Tests first

- `client/src/pages/team/Board.test.tsx`: "no board card (Day or member panel) has a done checkbox; a member card still shows 3/12 done". Update tests that ticked a Day card
  or a member panel card (drop them, or keep only what My day covers).

## Files likely touched

`client/src/pages/team/{TaskCard,TaskGroupCard,DayColumn}.tsx`, `Board.test.tsx`

## Docs to update

One line in `docs/behaviour.md` `/team` (no ticks on the board; Done only on My day).

## Resolution

Removed the `Checkbox`, the tick path and the `tickable` prop from `TaskCard`: no board card (Day or member panel) has a done tick; done tint, "n/m done" and the server route stay. Context mutation `setDayTaskDone` is now unused by the board (left in place).
Tests: Board.test.tsx 'no board card ... has a done checkbox' (failed first); the two tests that ticked on the board no longer tick.
Docs: behaviour.md `/team` Task card and group lines.
