# 052 — Change a card's time on the board (points follow)

| Type    | Severity | Area                             | Size | Status | Depends on | Reported        |
| ------- | -------- | -------------------------------- | ---- | ------ | ---------- | --------------- |
| feature | P2       | shared · db · server · ui · i18n | M    | fixed  | –          | user 2026-12-02 |

**Kickoff:** `Fix issue 052 (docs/issues/052-edit-task-time-on-card.md) using the fix-issue skill.`

## Problem / request

> "Make possible to change requered time in a task card when it is already assigned. for example default time is 30min, I assign it to employee 5 times and can change the time from 30 to 35min per task"

Admin, Team → Plan.

## Decisions (user, 2026-12-02)

- The edit changes **all copies on that card** (e.g. Maria's ×5 all become 35 min), for that day only. The library task stays 30 min.
- Works on **every** board card: Day column and employee cards.
- **Points follow minutes** proportionally: `points = max(1, round(points × new / old))` (30 min/30 pts → 35 min/35 pts).
- Dispatcher: done copies of the card change too (the card stays one group; the member's score follows).

## Evidence

- `shared/src/team.ts:125-126`: each day task stores its own `minutes`, `points` (no migration needed).
- `shared/src/schemas.ts:318` `dayTaskPatchSchema` = room | move; `server/src/routes/team.ts:151` `PATCH /days/:date/tasks/:id`.
- `client/src/lib/taskGroups.ts:31`: groups key on template, title, minutes, points → all copies must change together or the card splits.
- `client/src/pages/team/TaskCard.tsx` meta row "35 min 35 pts" (`t.team.library.min/pts`).

## Expected

- Click/tap the "30 min" on a card → a small number input (1–600 min), Enter/blur saves, Esc cancels. Card shows "35 min 35 pts"; column totals, member load bar and "6 h 50 min / 8 h" follow.
- One request for the whole card: `PATCH /team/days/:date/tasks/minutes { ids, minutes }` (`allow('team')`), one transaction, returns the tasks; 404 if an id is missing.
- My day (phone) shows the new time/points.

## Plan

1. `shared`: `dayTaskMinutesSchema` ({ ids: 1–50, minutes 1–600 int }); pure `scalePoints(points, old, new)`.
2. `sqlite-db`: `Db.team.setDayTaskMinutes(date, ids, minutes)`.
3. `auth`: route with `allow('team')`.
4. `ui`: `setDayTaskMinutes` in `teamMutations` (optimistic, uses `scalePoints`); inline editor in `TaskCard.tsx` meta row. `i18n`: aria-label "Time per task, minutes" in en/et/ru.

## Tests first

- `shared/src/team.test.ts`: "scalePoints 30→35 gives 35; never below 1".
- `server/tests/team.minutes.test.ts`: "changes minutes and points of all given copies", "housekeeper/reception 403", "unknown id 404", "minutes 0 → 400".
- `client/src/pages/team/Board.test.tsx`: "editing Maria's ×5 card to 35 min updates the card and her load".

## Files likely touched

- `shared/src/{team.ts,schemas.ts}`, `server/src/db/{types.ts,sqlite/team.ts}`, `server/src/routes/team.ts`, `client/src/context/stock/mutations.ts`, `client/src/pages/team/TaskCard.tsx`, `client/src/i18n/*.ts`, tests.

## Docs to update

`docs/behaviour.md` (Team → Plan, Team rules) · `docs/structure.md` (route).

## Manual check

Plan: assign Room check-in ×5 to Maria, click "30 min" → 35 → Enter: card "35 min 35 pts", her load +25 min; Day card the same; library still 30. Phone as Maria: 35 min.

## Resolution

`scalePoints` and `dayTaskMinutesSchema` in shared; `Db.team.setDayTaskMinutes` (one transaction, undefined when an id is missing); `PATCH /team/days/:date/tasks/minutes` (`allow('team')`, declared before `/:id`).
Client: `setDayTaskMinutes` mutation (optimistic) and an inline `MinutesField` in `TaskCard` (button to number input), i18n `team.plan.minutesLabel` in en/et/ru.
Tests: `scalePoints` (shared), `server/tests/team.minutes.test.ts`, Board test "editing Maria's x5 card to 35 min"; all failed first.
No difference from the plan.
