# 051 — Dragging a group card moves all its copies

| Type   | Severity | Area | Size | Status | Depends on | Reported        |
| ------ | -------- | ---- | ---- | ------ | ---------- | --------------- |
| change | P2       | ui   | S    | fixed  | –          | user 2026-12-02 |

**Kickoff:** `Fix issue 051 (docs/issues/051-drag-moves-whole-group.md) using the fix-issue skill.`

## Problem / request

> "I have a card in Day that have to be done 10 times, if i drag it to the employee, make it so all 10 times assigns to them"

Admin, Team → Plan. Today a drag moves one copy (#025); the stepper is for moving part of a group.

## Decisions (dispatcher)

- A drag carries the **whole card**: every open copy it stands for (same as ⋮ "Assign all to …" / "Unassign all"). Done copies of a member's group stay with that member.
- Applies to every drop target: Day → member (panel or tab), member → other member, member → Day. A single-copy card is unchanged.

## Evidence

- `client/src/pages/team/TaskCard.tsx:117`: `setData(TASK_DRAG, one.id)`: only one id is dragged.
- `client/src/pages/team/Board.tsx:48-49`: drop reads one id and calls `moveDayTask` once.
- ⋮ "all" actions already loop `copies.forEach((x) => moveDayTask(...))` (`TaskCard.tsx:89, 101`).
- Tests that assert the old rule: `Board.test.tsx:414` "dragging the group to an employee moves one copy, the stepper shows 9", `:483` "dragging the member's group to Day moves one copy".
- `docs/behaviour.md:142` "a drag moves its first copy".

## Expected

- Drag the Day ×10 card onto Maria → Maria ×10, no Day card left for that task. Drag her group back to Day → all open copies back in Day.
- Drop position (index) applies to the first copy, the rest follow in order.

## Plan

1. `ui` skill: `TaskCard` puts all open copy ids in the drag data (e.g. comma-joined under `TASK_DRAG`); `Board.tsx` drop moves each one (`moveDayTask`, consecutive indexes). The stepper's single-copy moves stay.
2. Docs: behaviour.md:142 and the Team member line ("a drag moves one copy" wording if present).

## Tests first

- `client/src/pages/team/Board.test.tsx`: rewrite `:414` → "dragging the ×10 group to an employee assigns all 10" (10 move requests / Maria ×10, Day has none); rewrite `:483` → "dragging the member's group to Day moves all open copies (done stay)".

## Files likely touched

- `client/src/pages/team/TaskCard.tsx`, `client/src/pages/team/Board.tsx`, `Board.test.tsx`

## Docs to update

`docs/behaviour.md` (Team → Plan → Day and Team members bullets).

## Manual check

Plan: Day ×10 Room check-in → drag onto Maria's tab label and onto her panel: all 10 go to her. Drag her card to Anna: all move. Drag back to Day: all back. Stepper still moves one at a time.

## Resolution

`TaskCard` drag data is now the comma-joined ids of every open copy (all copies if none open); `Board.drop` moves each in order at consecutive indexes (first at the drop position) and ignores a drop onto one of its own copies.
Tests: the two old one-copy Board tests rewritten (10 PATCHes to Anna; 11 open copies back to Day, the done one stays without a stepper); seen failing first.
Docs: behaviour.md Day and Team members bullets.
