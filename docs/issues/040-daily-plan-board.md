# 040 — Daily plan on the board: Day fills from the plan; assigned tasks stay in Day, grey

| Type    | Severity | Area | Size | Status | Depends on | Reported        |
| ------- | -------- | ---- | ---- | ------ | ---------- | --------------- |
| feature | P1       | ui   | M    | fixed  | 039        | user 2026-12-02 |

**Kickoff:** `Fix issue 040 (docs/issues/040-daily-plan-board.md) using the fix-issue skill.`

Part 2 of 2. Request, decisions and API: see 039.

## Expected

- **Opening a day** (today or later) on the Plan tab calls `POST /team/days/:date/open` once per day shown (via `StockContext`, merging the answer);
  a day that gets filled shows its plan tasks ×1 at once. Past days: no call.
- **Assigned tasks stay in Day, grey:** the Day column lists, in plan/Day order, the open pool cards as today (×n, stepper) **and** for the copies
  assigned to employees a grey card per task + member ("Room check-in cleaning ×3 · Maria", muted colours, `text-fg-muted`/`bg-surface-muted` tokens,
  a small avatar/initial or the name, ✓ count if done). A task with every copy assigned shows only grey card(s), so the Day list never loses it (this is
  what keeps the plan's order and list). Grey cards aren't draggable from Day and have no stepper; clicking one opens that member's tab (or a tooltip
  "Assigned to Maria"). The Day stepper counts the **open** pool only (unchanged), the Day total keeps counting the whole day.
- **A small line** in the Day header: "Repeats on the next days" (info icon with a tooltip: "Tomorrow and later start with this list, each task once.
  Changing a day changes the following days, never the earlier ones.") — shown when the day has tasks.
- Removing the last copy of a task (⋮ Remove from day / Remove all) removes it from the list → from the plan from this day on (039 does it); the grey
  cards' ⋮ has no Remove (it is done in the member panel).
- Texts en/et/ru; tokens only.

## Tests first

- `client/src/pages/team/Board.test.tsx`: "opening tomorrow calls open and shows its plan tasks ×1"; "a past day doesn't call open";
  "assigning a copy leaves a grey 'assigned to Maria' card in Day, not draggable, no stepper"; "a task fully assigned still shows in Day (grey)";
  "the Day header says it repeats on the next days".

## Files likely touched

`client/src/context/StockContext.tsx` (`openDay`), `client/src/pages/team/{DayColumn,TaskGroupCard,TaskCard}.tsx`, `client/src/lib/taskGroups.ts`
(assigned groups for Day), `i18n/*`, tests

## Docs to update

`docs/behaviour.md` Team Plan tab, `ui` skill.

## Manual check

Desktop Plan, today: Day has Room cleaning ×10, Minibar ×1, General cleaning ×1. Drag 3 cleanings to Maria → Day shows ×7 and a grey "×3 · Maria".
Open tomorrow: Room cleaning ×1, Minibar ×1, General cleaning ×1 in the same order. Add "Laundry" tomorrow, go to the day after: it has Laundry too;
go back to today: unchanged. Clear a day completely, reopen it: stays empty.

## Resolution

- `openDay` mutation (`POST /team/days/:date/open`, skipped for past days; applied only while the day is empty on screen), called by `Board` on each date ≥ today.
- `dayEntries` (`lib/taskGroups.ts`): pool groups + one grey card per task + member; jobs in Day order, plan jobs reordered by `planFor` within their slots so a fully assigned task keeps its place.
- Grey cards use `bg-surface-2` (no `bg-surface-muted` token exists); a tooltip "Assigned to Maria" instead of opening the tab. The "Repeats" line shows only on days ≥ today.
- `moveDayTask` now also updates `team.plans` on screen for a same-list reorder (else the plan-ordered list would lag until the poll).
- Tests: 5 in `Board.test.tsx` (seen failing first), `dayEntries` in `taskGroups.test.ts`.
