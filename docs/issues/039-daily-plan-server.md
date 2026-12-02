# 039 — Daily plan: the Day list repeats on future days (shared · db · server)

| Type    | Severity | Area                 | Size | Status | Depends on | Reported        |
| ------- | -------- | -------------------- | ---- | ------ | ---------- | --------------- |
| feature | P1       | shared · db · server | M    | fixed  | 038        | user 2026-12-02 |

**Kickoff:** `Fix issue 039 (docs/issues/039-daily-plan-server.md) using the fix-issue skill.`

Part 1 of 2 (039 server → 040 board).

## Problem / request

The user: "make a preset for a daily plan possible: once the admin combines the daily list, make this list repeatable for the future, until changed,
but make all tasks qty 1. This should be one entity. To keep it, don't remove tasks that were assigned, just make them grey so the admin can see this
task was already assigned."
Clarified (2026-12-02):

- **Saved automatically**, no button: "it is saved automatically when at least one task is dragged or added there. Just the order stays the same for
  the future. Basically it is the same column, the admin just manages numbers and maybe a few tasks every day."
- "If the admin changed the list for a future date, it should not change previous days."
- **The plan keeps each task once** (Day ×10 → the plan has it once; a new day starts at ×1, the admin sets the numbers).
- Fills **every day** (no weekday/schedule filter).

## Design (dispatcher)

- **One entity, versioned by date:** `TeamPlan = { from: YYYY-MM-DD, templateIds: string[] }[]` (ordered task list). The plan for day D = the version
  with the latest `from ≤ D`. Stored in `team_plans (from_date TEXT PRIMARY KEY, template_ids TEXT /* JSON */)` (migration 17; 16 = 037).
- **Auto-save:** after any admin write that changes which tasks a day D (D ≥ today) has or their order (add/copy, remove, reorder, assign/unassign
  doesn't change the set), the server upserts version `from = D` = the distinct `templateId`s of D's day tasks (assigned ones included), in Day order
  (first appearance by `pos`); tasks without a template (deleted template) are skipped. A day whose list becomes empty stores an empty version (the
  plan stops from there). Earlier versions are untouched, so earlier days never change; **later versions are kept** (a later day the admin already
  edited keeps its own list).
- **Fill:** a day D ≥ today that has **never been filled or edited** gets one unassigned copy of each plan task (qty 1, plan order) the first time it is
  read: by the admin's board (`POST /team/days/:date/open`, `allow('team')`, idempotent, returns the day's tasks) and by `GET /me/day` (today).
  Track it in `team_days_filled (date TEXT PRIMARY KEY)` (also set by any admin edit of that day), so a day the admin cleared on purpose is not refilled.
  Past days are never filled. Templates since deleted are skipped. The built-in General cleaning (037) fills as one card without a room. `single`
  (036) is copied as usual.
- Backups carry `plans` and `daysFilled` (in `StockData.team`, `normalizeTeam`; old backups without them = no plan). Prune with the team history.

## Evidence

- `team_day_tasks (date, template_id, member_id, pos, …)`, team repo `server/src/db/sqlite/team.ts`, routes `server/src/routes/team.ts`
  (`/team/days/:date/tasks` …), `server/src/routes/me.ts` (`GET /me/day`), shared `shared/src/team.ts` (`normalizeTeam`, `pruneTeam`).

## Tests first

- `shared/src/team.test.ts`: "planFor picks the latest version on or before the day"; "planFromDay = distinct templates in Day order".
- `server/tests/team.plan.test.ts` (new):
  - "adding a task to tomorrow saves a plan version from tomorrow (each task once, Day order, assigned included)";
  - "opening an unfilled day after it gets one copy of each plan task; opening it again adds nothing";
  - "a day cleared by the admin isn't refilled"; "past days are never filled";
  - "editing a later day doesn't change an earlier day's plan or tasks";
  - "GET /me/day fills today from the plan for the member's day"; "deleted template skipped";
  - "backup/restore keeps plans"; "reception/housekeeper → 403 on /team/days/:date/open".

## Files likely touched

`shared/src/{team,types,schemas}.ts`, `server/src/db/{types.ts,sqlite/migrations.ts,sqlite/team.ts}`, `server/src/routes/{team,me}.ts`, tests

## Docs to update

`docs/behaviour.md` Team (data model + "Daily plan" rule), `docs/structure.md` (route), `sqlite-db` + `auth` skills.

## Manual check

In 040.

## Resolution

- `TeamData.plans?`/`daysFilled?` + `planFor`/`planFromDay` (shared, normalized/pruned, in backups); migration 17 `team_plans`, `team_days_filled` (days with tasks before it count as filled).
- Repo: add/copy, remove and reorder save the plan version from that day (≥ today) and mark it filled; `openDay` fills an unfilled day once; `POST /team/days/:date/open` (`allow('team')` via the router), `GET /me/day` fills today.
- Decision: assigning/unassigning (a move to another owner) marks the day filled but doesn't resave the plan; a reorder within the same list does. A day with no plan isn't marked filled by opening it.
- Tests: `shared/src/team.test.ts` (3 new), `server/tests/team.plan.test.ts` (9), failed first.
