# 068 — Library tasks: "Show when it was last done" (data)

| Type    | Severity | Area                 | Size | Status | Depends on | Reported        |
| ------- | -------- | -------------------- | ---- | ------ | ---------- | --------------- |
| feature | P2       | shared · db · server | S    | fixed  | 067        | user 2026-12-06 |

**Kickoff:** `Fix issue 068 (docs/issues/068-task-last-done-data.md) using the fix-issue skill.`

## Problem / request

> "creating or editing a task i wanna see a toggle 'show when it was last time done' using the same principle as with general cleaning in rooms. … several tasks have to be done twice and once in a week, so admin may see how long ago it was done by a housekeeper. Housekeeper task list should update this info. No additional comments needed from employee."

This issue is the data; the UI is #069. Housekeepers change nothing: their Done (sets `doneAt`) is what updates it.

## Decisions (user, 2026-12-06)

- Per task: the toggle + "Should be done every N days" (1–365, default 7 when turned on). Colour: green ≤ N days, yellow N+1, red later; never done = "—", red (like `cleaningLevel`).
- Shown with days **and** who did it. Admin only (Library + board cards), not on My day.

## Evidence

- `shared/src/team.ts:104` `TaskTemplate`; `shared/src/rooms.ts:58` `cleaningLevel` (the colour rule to mirror); `daysBetween` `:51`.
- `server/src/db/sqlite/migrations.ts:219` (`single`: how template columns were added).

## Expected

- `TaskTemplate.everyDays?: number` (present = tracked; absent = off). zod in create/edit schemas; `normalizeTeam` drops invalid; backup keeps it. Day copies don't carry it.
- Migration 23: `team_templates.every_days INTEGER` (NULL = off).
- Pure shared helper `lastDone(team, templateId, today)` → `{ date, memberId? } | undefined`: the latest day ≤ `today` with a done copy of that template (latest `doneAt` that day wins). And `lastDoneLevel(lastDate, today, everyDays)` → `{ days, color }`.
- Turning it on works for history: copies done before the toggle count.

## Plan

1. `shared` types/zod + helpers → 2. `sqlite-db` migration, row mapping in `db/sqlite/team.ts` → 3. routes need no change unless the schemas live there.

## Tests first

- `shared/src/team.test.ts`: "lastDone finds the latest done copy on or before today"; "lastDoneLevel is green up to N days, yellow on N+1, red after, red when never".
- `server/tests/team.*.test.ts`: "a template's everyDays is saved, edited, cleared and kept in backups".

## Files likely touched

`shared/src/team.ts` (+ schemas, tests), `server/src/db/sqlite/{migrations,team}.ts`, server tests.

## Docs to update

`docs/behaviour.md` (Team data model, Library).

## Manual check

Covered with #069.

## Resolution

`TaskTemplate.everyDays` (1-365, absent = off): zod in create/patch (patch `null` clears) and backup (invalid dropped, also in `normalizeTeam`); migration 23 `team_templates.every_days`; day copies don't carry it.
Shared helpers `lastDone(team, templateId, today)` and `lastDoneLevel(lastDate, today, everyDays)` (green <= N, yellow N+1, red later/never).
Tests: `shared/src/team.test.ts` (2), `server/tests/team.colors.test.ts` (1); all failed first. No UI yet (#069).
