# 008 — Planning board: day pool, member columns, drag and drop

| Type    | Severity | Area | Size | Status | Depends on | Reported        |
| ------- | -------- | ---- | ---- | ------ | ---------- | --------------- |
| feature | P1       | ui   | M    | open   | 007        | user 2026-12-02 |

**Kickoff:** `Fix issue 008 (docs/issues/008-planning-board.md) using the fix-issue skill.`

## Problem / request

Stage "Team". Shared decisions for the whole stage: `docs/issues/001-team-rules-and-types.md` → "Stage decisions"; read that section first. UI rules: `ui` + `i18n` skills (all text en/et/ru, semantic colour tokens, no new libraries). On the Plan tab the admin drags library tasks into the **Day** column (copy; the same task can be added
many times), then drags day tasks onto **team members** to fill each one's working time. The goal is to see at a
glance that everybody's day is filled, not overloaded.

## Evidence

- Library cards from 007 (`application/x-team-template`); `/team/days/:date/tasks` routes (004);
  `memberDay`, `unassigned`, `memberLoad`, `dayProgress` (001); `DateContext` + the existing day picker used by other pages.

## Expected

- Plan tab uses the selected day (existing day picker; any day).
- **Day** column: unassigned tasks of that day, total time. Drop a library card → copy (POST). Drop a member's task → unassign.
- **Member columns**: one per non-archived member **scheduled** that day (hours > 0), plus any member who has tasks
  that day but no hours (marked "not scheduled"). Header: name, "6 h 50 min / 8 h" and a load bar; **red** when over;
  done % for the day. Drop a day task → assign; drop from another member → move; drop a library card → copy + assign.
  Drop position sets `index` (reorder within a column too).
- Task card: title, minutes, points, ⭐, ✓ when done (admin can tick/untick), menu fallback (keyboard/touch/tests):
  "Assign to ▸ <members>", "Unassign", "Remove from day"; library card menu "Add to day".
- No scheduled members → hint "Nobody scheduled — set hours in Schedule" with a link to the tab.
- Native HTML5 DnD only (no library). Visible drop highlight. Desktop layout; columns scroll horizontally inside the board if many members.
- `teamMutations`: `addDayTask`, `moveDayTask`, `setDayTaskDone`, `removeDayTask` (optimistic, rules from shared).

## Plan

1. `pages/team/Board.tsx`, `DayColumn.tsx`, `MemberColumn.tsx`, `TaskCard.tsx`, a small `useDropTarget` hook.
2. Mutations + texts.

## Tests first

- `client/src/pages/team/Board.test.tsx`: "only scheduled members get columns, plus unscheduled with tasks";
  "Add to day (menu) sends POST and shows the copy"; "Assign to (menu) moves it and the header load updates";
  "over hours shows the red state"; "drop event with a template id copies and assigns" (fireEvent.drop with a stub dataTransfer);
  "unassign returns it to Day".

## Files likely touched

- `client/src/pages/team/*`, `context/stock/mutations.ts`, `i18n/*`

## Docs to update

`ui` skill "Page files"; `docs/structure.md`; `docs/behaviour.md` `/team` Plan tab (copy/move rules, overload).

## Manual check

Desktop: schedule Anna 8 h, Maria 6 h today (Schedule tab, or 009 not done yet → via API); drag tasks into Day,
then onto Anna/Maria; drag between them and back; overfill Maria → red; pick tomorrow and plan it; tick one as admin.

## Resolution

_(filled by the fixer)_
