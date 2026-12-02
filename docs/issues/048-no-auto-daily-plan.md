# 048 — Stop filling future days from the daily plan automatically

| Type   | Severity | Area                             | Size | Status | Depends on | Reported        |
| ------ | -------- | -------------------------------- | ---- | ------ | ---------- | --------------- |
| change | P2       | shared · db · server · ui · i18n | M    | fixed  | –          | user 2026-12-02 |

**Kickoff:** `Fix issue 048 (docs/issues/048-no-auto-daily-plan.md) using the fix-issue skill.`

## Problem / request

> "Now I do not want that Day planing is automatically applyed to the future days. add a btn next to the Day 'Apply for tomorrow' so it copies task list for tomorow"

This issue removes the automatic part (#039/#040); the button is #049.

## Evidence

- `server/src/db/sqlite/team.ts:222` `openDay`: fills an empty day ≥ today from `planFor(readPlans(), date)`; `edited()` saves plan versions (`planFromDay`, `shared/src/team.ts`).
- Callers: `routes/team.ts:124` `POST /team/days/:date/open`, `routes/me.ts:39` (`/me/day`), client `openDay` in `context/stock/mutations.ts:803` + `pages/team/Board.tsx:32`.
- `DayColumn.tsx:52-54`: header "Repeats on the next days" ⓘ (`team.*.repeats`, `repeatsHint`).
- `docs/behaviour.md` "Daily plan" bullets (~199-203) and weak spot "A future day keeps the plan…".

## Expected

- A new day starts empty (board and My day); nothing is copied by itself. Editing a day saves no plan.
- The "Repeats on the next days" line and its tooltip are gone (keys removed in en/et/ru).
- Old backups with `plans`/`daysFilled` still restore (fields accepted and ignored).

## Plan

1. `shared`: drop `planFor`/`planFromDay` and their use; keep `plans?`/`daysFilled?` in the zod schema only as optional, ignored (or strip on parse) so old backups pass.
2. `sqlite-db`: remove `openDay`, `edited()` plan saving, `readPlans`/`markFilled` and the plan import/export in `rows.ts`/`index.ts`; a new migration drops `team_plans` and `team_days_filled` (never edit migration 17).
3. Server: remove `POST /team/days/:date/open` and the `openDay` call in `/me/day`; `Db` interface follows.
4. Client (`ui`, `i18n`): remove `openDay` from `StockContext` and `Board.tsx`; remove the repeats line/tooltip and its text.
5. Docs: behaviour.md Daily plan + the weak spot; structure.md route list; `team.plan` test file.

## Tests first

- `server/tests/team.plan.test.ts` → rewrite: "a future day stays empty after today's tasks are edited" (`GET /data` / `/me/day` for tomorrow returns no tasks); "an old backup with plans/daysFilled restores".
- Remove the tests of the auto fill.

## Files likely touched

- `shared/src/team.ts`, `shared/src/schemas.ts`, `server/src/db/{types.ts,sqlite/team.ts,sqlite/rows.ts,sqlite/index.ts,sqlite/migrations.ts}`, `server/src/routes/{team.ts,me.ts,data.ts}`, `client/src/context/stock/mutations.ts`, `client/src/pages/team/{Board,DayColumn}.tsx`, `client/src/i18n/*.ts`, tests.

## Docs to update

`docs/behaviour.md` (Team: Daily plan, Plan → Day, weak spots) · `docs/structure.md` (routes, tests) · `sqlite-db` skill if it lists the plan tables.

## Manual check

Plan today with 3 tasks; switch to tomorrow and the day after: both empty. Phone as Maria tomorrow: no tasks. No "Repeats on the next days" line.

## Resolution

- Removed the daily plan everywhere: `planFor`/`planFromDay`/`TeamPlan`, `plans`/`daysFilled` in `TeamData` (zod strips them from old backups), `openDay` (Db, sqlite, `POST /team/days/:date/open`, `/me/day`, `StockContext`, `Board`), `edited()` plan saving.
- Migration 18 drops `team_plans` and `team_days_filled` (17 untouched).
- Day column: "Repeats on the next days" line + tooltip and its en/et/ru keys gone; `DayColumn` lost its `plan` prop (`dayEntries` keeps its optional `plan` arg, unused).
- Tests: `server/tests/team.plan.test.ts` rewritten (future day stays empty incl. `/me/day`, `/open` → 404; old backup with plans/daysFilled restores) — failed first; `Board.test.tsx` "tomorrow starts empty, no Repeats line"; plan tests removed from `shared/src/team.test.ts`.
