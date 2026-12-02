# 019 — Plan board layout: library with search · today · employee tabs

| Type   | Severity | Area | Size | Status | Depends on | Reported        |
| ------ | -------- | ---- | ---- | ------ | ---------- | --------------- |
| change | P1       | ui   | M    | fixed  | 008, 011   | user 2026-12-02 |

**Kickoff:** `Fix issue 019 (docs/issues/019-plan-board-three-columns-member-tabs.md) using the fix-issue skill.`

## Problem / request

Stage "Team". Shared decisions: `docs/issues/001-team-rules-and-types.md` → "Stage decisions". UI rules: `ui` + `i18n` skills.

The user, after 008: "I want to see one column with all tasks, scrollable with search, second column with today's tasks,
and total time, third window has three tabs, three employees. So admin can drag tasks from today's window to employee window."
Today (008) the Plan tab is Library · Day · one column **per member** side by side, scrolling sideways.

## Evidence

- `client/src/pages/team/PlanBoard.tsx` (layout), `Board.tsx` (all drop handling, `application/x-team-template` /
  `application/x-team-task`), `DayColumn.tsx`, `MemberColumn.tsx` (header: planned/scheduled, load bar, Overloaded, done %,
  level badge from 011), `Library.tsx`, `TaskCard.tsx`, `useDropTarget.ts`.
- `client/src/components/ui/Tabs.tsx` (used by `pages/Team.tsx:50`) — reuse it for the employee tabs.
- Tests: `client/src/pages/team/Board.test.tsx` (8), `Library.test.tsx`.

## Expected

Three fixed columns on desktop, each the full board height with **its own vertical scroll** (the page itself doesn't scroll sideways):

1. **All tasks** (library): a search field at the top (filters by title and description, case- and accent-insensitive,
   clear ×; "No tasks match" empty state), then the scrollable list. New task / edit / delete / Add to day as now.
   Library reordering by drag is disabled while a search is active.
2. **Today** (the selected day; day switcher stays): unassigned tasks of that day, scrollable, and a **total time**
   footer always visible: "Total 5 h 40 min" for the column, plus a smaller "Whole day: 21 h 10 min planned" (all tasks of the day).
3. **Employees** window with **one tab per member shown that day** (scheduled, or with tasks; same rule as 008). Each tab label:
   name + "6 h 50 / 8 h" (red when over). The open tab's panel = that member's header (load bar, Overloaded, done %, level badge)
   and task list (scrollable). Many members → the tab strip scrolls sideways inside the window.
   - **Drag from Today → onto a tab label** assigns to that member without switching tab; the label highlights as a drop target.
     Hovering a tab label ~600 ms while dragging opens it.
   - Drag from Today → onto the open panel assigns to that member (position by drop point, as now).
   - Drag from the panel → back onto Today unassigns; → onto another tab label moves it.
   - Library cards may still be dropped on Today, on a tab label or on the panel (copy, + assign).
   - Remembers the last open tab per session (state, not storage); if that member isn't shown on the chosen day, the first tab opens.
   - Nobody scheduled → the window shows the existing hint linking to Schedule.

- Keyboard/touch fallback stays (⋮ menu: Assign to …, Unassign, Remove from day).
- Keep all mutations and shared rules as they are (`placeDayTask` etc.); this is a layout/drop-target change.

## Plan

1. `PlanBoard.tsx`: 3-column grid (`minmax` widths, e.g. 1fr · 1fr · 1.4fr), each column `overflow-y-auto` within a fixed
   board height (viewport minus header).
2. `Library.tsx`: search field + filter (shared helper if a normalize/accent function already exists — grep `normalize` in client/src/lib).
3. `DayColumn.tsx`: sticky total footer.
4. New `MemberTabs.tsx` (uses `components/ui/Tabs`, drop targets on labels via `useDropTarget`), panel reuses `MemberColumn`'s
   header/list (rename to `MemberPanel` if clearer). `Board.tsx` passes the drop handlers.
5. Texts (search placeholder, no match, total labels) in en/et/ru.

## Tests first

- `client/src/pages/team/Library.test.tsx`: "search filters by title and description; clear restores; no-match text".
- `client/src/pages/team/Board.test.tsx`: update to tabs — "one tab per shown member with planned/scheduled label";
  "dropping a day task on a tab label assigns it without switching tab"; "switching tab shows that member's tasks";
  "Today footer shows the column total and the whole-day total"; keep the menu/unassign/remove tests.

## Files likely touched

- `client/src/pages/team/{PlanBoard,Board,DayColumn,MemberColumn,Library}.tsx`, new `MemberTabs.tsx`, `i18n/*`, tests

## Docs to update

`docs/behaviour.md` `/team` Plan tab (layout, tab drops); `docs/structure.md`; `ui` skill "Page files".

## Manual check

Desktop as admin with 3 scheduled members: search the library ("clean"); add several tasks to Today and watch the total;
drag a task onto Maria's tab label (stays on current tab, Maria's label time grows); hover a label while dragging → it opens;
drag back to Today; each column scrolls on its own with a long list; nothing scrolls sideways on a 1280 px screen.

## Resolution

Fixed.

- `PlanBoard.tsx`: `lg` grid `1fr · 1fr · 1.4fr` at `100dvh − 12rem` (min 28rem); each column's body is
  `overflow-y-auto`, so the three scroll on their own. Phones stack the columns as before.
- `Library.tsx`: search field (×, Escape) filtering by title + description through the new
  `client/src/lib/search.ts` (`foldText`, `matchesText`: NFD + strip diacritics, lower case); "No tasks match";
  dropping a library card on another one doesn't reorder while a search is active.
- `DayColumn.tsx`: footer outside the scroll area with "Total: …" (the column) and "Whole day: … planned".
- New `MemberTabs.tsx`: one tab per shown member (same rule as 008), label name + "planned / scheduled"
  (red when over), tab labels are drop targets (assign / move / copy+assign, appended, tab doesn't switch),
  a drag hovering a label 600 ms opens it, the picked tab is kept in state (falls back to the first).
  `MemberColumn.tsx` → `MemberPanel.tsx` (a plain region inside the Employees card, own scroll).
  `components/ui/Tabs.tsx` got optional `tabProps` per item, `label`, `listClassName`, `panelClassName`.
- Text: `team.plan.wholeDay`, `team.library.search/searchClear/noMatch` in en/et/ru.
- Tests: Library "search filters by title and description; clear restores; no-match text"; Board rewritten
  to tabs: tab labels, switching tab, Day footer totals, drop on a tab label, hover opens a tab, panel →
  Day unassigns, template drop on panel and tab label; kept menu/unassign/remove/done/nobody tests.
  All new ones failed first (no tab / search / footer text).
- Differs from the plan: the "Today" column keeps its existing title "Day" (it's the selected day, not always
  today). The remembered tab lives in `MemberTabs` state, so it resets when leaving the Plan tab.
