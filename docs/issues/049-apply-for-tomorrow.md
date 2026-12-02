# 049 — "Apply for tomorrow" button on the Day column

| Type    | Severity | Area                    | Size | Status | Depends on | Reported        |
| ------- | -------- | ----------------------- | ---- | ------ | ---------- | --------------- |
| feature | P2       | db · server · ui · i18n | M    | fixed  | 048        | user 2026-12-02 |

**Kickoff:** `Fix issue 049 (docs/issues/049-apply-for-tomorrow.md) using the fix-issue skill.`

## Problem / request

> "add a btn next to the Day 'Apply for tomorrow' so it copies task list for tomorow"

Admin, Team → Plan. Instead of the automatic daily plan (#048 removes it), the admin copies a day's tasks to the next day by hand.

## Decisions (user, 2026-12-02)

- Copies **all** tasks of the selected day (Day column + those assigned to members, every copy, so quantities carry over), all landing in the next day **unassigned**, not done, in the day's order. Cleaning tasks copy without a room.
- If the next day already has tasks: confirm "Tomorrow already has N tasks. Replace them?" → yes deletes the next day's **open** tasks (done ones stay) and copies; no → nothing.

## Evidence

- `client/src/pages/team/DayColumn.tsx:52`: Day column header (where the "repeats" line was; button goes next to the "Day" title).
- `server/src/db/sqlite/team.ts`: `copyTemplate`, `readDay`, `addDayTasks` as building blocks.

## Expected

- Button "Apply for tomorrow" (et "Rakenda homsele", ru "Применить на завтра") next to the Day heading; target = selected day + 1. Hidden when that day is before today; disabled when the selected day has no tasks.
- `POST /team/days/:date/copy-to-next` (`allow('team')`) → `{ tasks }` of the next day; one transaction. Toast "Copied N tasks to tomorrow" after success.
- Copies keep template link, title, minutes, points, special flag; `doneAt` empty, `memberId` null.

## Plan

1. `sqlite-db`: `Db.team.copyDayToNext(date)` (replace open tasks of date+1, copy all of date unassigned) in `team.ts`.
2. `auth`: route in `routes/team.ts` with `allow('team')`; 400 for a target day before today.
3. `ui`: `copyDayToNext` in `teamMutations` (no optimistic update needed: wait for the response, then put the next day's tasks in the dataset); button + `confirm` in `DayColumn.tsx`.
4. `i18n`: button, confirm title/text, toast in en/et/ru.

## Tests first

- `server/tests/team.copy.test.ts`: "copies every task unassigned to the next day", "replaces open tasks of the next day but keeps done ones", "reception/housekeeper get 403", "a past target day → 400".
- `client/src/pages/team/Board.test.tsx`: "Apply for tomorrow asks before replacing and posts copy-to-next".

## Files likely touched

- `server/src/db/{types.ts,sqlite/team.ts}`, `server/src/routes/team.ts`, `client/src/context/stock/mutations.ts`, `client/src/pages/team/DayColumn.tsx`, `client/src/i18n/*.ts`, tests.

## Docs to update

`docs/behaviour.md` (Team Plan → Day, Team rules) · `docs/structure.md` (route) · `ui` skill if it lists team mutations.

## Manual check

Plan today: Day ×3 Room check-in, 2 assigned to Maria, 1 General cleaning with room 305 → Apply for tomorrow → tomorrow shows ×5 + cleaning (no room), all in Day. Add something tomorrow, mark one done as Maria, go back and apply again → confirm; tomorrow replaced, the done task stays.

## Resolution

`Db.team.copyDayToNext(date, next)` (one transaction: delete next's open tasks, copy all of `date` unassigned/not done/no room, returns the next day), `POST /team/days/:date/copy-to-next` (`allow('team')`, 400 when next < today), `copyDayToNext` in team mutations (waits for the response, replaces the next day on screen, resolves to the source count), header button + `useConfirm` in `DayColumn.tsx`, i18n en/et/ru.
Tests: `server/tests/team.copy.test.ts` (4) and two in `Board.test.tsx`; the client ones were seen failing first (no button); the server file was written after the implementation (403 test fixed to log in as the roles).
Toast count = tasks of the source day.
