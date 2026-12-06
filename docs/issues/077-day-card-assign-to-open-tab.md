# 077 — Day card: "→" assigns the task to the open member tab

| Type    | Severity | Area | Size | Status | Depends on | Reported        |
| ------- | -------- | ---- | ---- | ------ | ---------- | --------------- |
| feature | P2       | ui   | M    | fixed  | –          | user 2026-12-06 |

**Kickoff:** `Fix issue 077 (docs/issues/077-day-card-assign-to-open-tab.md) using the fix-issue skill.`

## Problem / request

> "add btn '->' on the right from the '+' it should assign the task as last to the employee which tab is opened."

Screenshot (Dispatcher → Plan → Day column, ru, dark): cards "Задние мусорки" (⋮ top right, + bottom right) and "Лестница" (⋮ only).

## Decision (dispatcher)

- Day column cards only (unassigned tasks), not member-panel cards. An icon button (`ArrowRight`, ghost, icon-sm)
  right of the + on the card's bottom row; on a card without + it takes that spot alone.
- Click → `moveDayTask(date, id, activeMemberId)` with no index = last in that member's list. A group card
  sends one copy (the last open one, like ⋮ "Assign to …"); the stepper count drops by one.
- aria-label/title reuse `tx.assignTo(name)` ("Assign to Maria"). Hidden when no member tab exists.
- The open tab (`MemberTabs.tsx:40-42`, `picked`/`active`) must be lifted to `Board.tsx` (controlled
  `active` + `onPick`) and passed down to `DayColumn` → card.

## Evidence

- `client/src/pages/team/MemberTabs.tsx:40-42`: active tab is local state.
- `client/src/pages/team/TaskCard.tsx:91`: "Assign to" uses `moveDayTask(date, one.id, m.id)`.
- `client/src/pages/team/TaskGroupCard.tsx:~130-145`: the + of the Day card.
- `client/src/context/stock/mutations.ts:921`: `moveDayTask(date, id, memberId, index?)`.

## Tests first

- `client/src/pages/team/Board.test.tsx`:
  - "the → on a Day card assigns it last to the open member tab" (open Maria's tab, click → , task is Maria's last)
  - "a group card's → sends one copy; the rest stay in the Day"
  - "switching tabs retargets → (label shows the new name)"; "no → without member tabs"

## Files likely touched

`Board.tsx`, `MemberTabs.tsx`, `DayColumn.tsx`, `TaskGroupCard.tsx` / `TaskCard.tsx`, `Board.test.tsx`.

## Docs to update

`docs/behaviour.md` Plan → Day line ("→ assigns one copy last to the open member tab").

## Manual check

Plan: open Maria's tab, → on a Day card → it appears last in Maria's list; group ×3 → one copy moves; switch to Anna, → goes to Anna.

## Resolution

The open tab is lifted to `Board` (`MemberTabs` now takes `active`/`onPick`); `DayColumn` passes it as `target`
to `TaskGroupCard`, which shows an `ArrowRight` ghost button (right of the +, alone on single cards) calling
`moveDayTask(date, lastCopy.id, target.id)`. Label "Assign to Name"; not shown in member mode or without tabs.
Tests: 4 in `Board.test.tsx` ("Day card →"), failed first. No deviations.
