# 036 — Library toggle: "Several copies allowed" / "One per card"

| Type    | Severity | Area                      | Size | Status | Depends on | Reported        |
| ------- | -------- | ------------------------- | ---- | ------ | ---------- | --------------- |
| feature | P1       | shared · db · server · ui | M    | fixed  | 035        | user 2026-12-02 |

**Kickoff:** `Fix issue 036 (docs/issues/036-one-per-card-toggle.md) using the fix-issue skill.`

Part 1 of 3 of the "General cleaning task" request (036 → 037 → 038).

## Problem / request

The user: "add a toggle when a task is created: multiple tasks available / only one per card. Multiple by default." A one-per-card task is
never merged into a "×n" card or stepped: every copy is its own card (needed by 037's General cleaning task, where each card has its own room).

## Evidence

- `server/src/db/sqlite/migrations.ts:178` `team_templates`, `:183` `team_day_tasks` (no such flag); last migration 14 (`member look`).
- `shared/src/team.ts` `TaskTemplate`, `TeamDayTask`, zod bodies; `normalizeTeam`.
- Grouping: `client/src/lib/taskGroups.ts` (`groupDayTasks`, `groupMemberTasks`, `planStepper`), `client/src/pages/myday/order.ts` (`myDayGroups`).
- Library editor: `client/src/pages/team/Library.tsx` (+ its template form), Day/member cards `TaskGroupCard.tsx`, `TaskCard.tsx`, `MemberPanel.tsx`, `DayColumn.tsx`.

## Expected

- Template field `single?: true` (stored only when on; "Several copies allowed" = default, nothing stored). Copied into each day task (like
  title/minutes), so editing the template later doesn't change planned copies. Migration 15: `single INTEGER NOT NULL DEFAULT 0` on both tables.
  Backups carry it (`normalizeTeam` drops false).
- Template form: a toggle "One per card" (off by default), with a short hint "Each copy is its own card; no ×n".
- Grouping: a `single` task is never grouped with others (each copy its own group of 1) in Day, member panel and My day; its card has **no stepper**
  (no + / − / number); the library "+" still adds one card per press; "Add another" in ⋮ still works (another separate card).
- Existing behaviour for ordinary tasks unchanged.
- Texts en/et/ru.

## Plan

shared (type, zod, normalize, tests) → migration 15 + repo (sqlite-db skill) → routes accept/return it → client: form toggle, grouping helpers skip
`single`, cards hide the stepper.

## Tests first

- `shared/src/team.test.ts`: "normalizeTeam keeps single only when true".
- `server/tests/team*.test.ts`: "template single is stored, copied into day tasks, and survives backup/restore".
- `client/src/lib/taskGroups.test.ts`: "single copies are never grouped".
- `client/src/pages/team/Board.test.tsx`: "two copies of a one-per-card task show as two cards without a stepper"; Library test: "the toggle saves single".
- `client/src/pages/MyDay.test.tsx`: "two single copies are two cards".

## Files likely touched

`shared/src/team.ts`, `server/src/db/sqlite/{migrations,team,rows}.ts`, `server/src/routes/team.ts`, `client/src/lib/taskGroups.ts`,
`client/src/pages/myday/order.ts`, `client/src/pages/team/{Library,TaskGroupCard,TaskCard,MemberPanel,DayColumn}.tsx`, `i18n/*`, tests

## Docs to update

`docs/behaviour.md` Team (data model line + Plan tab), `docs/structure.md` if files added, `sqlite-db` skill (migration 15), `ui` skill.

## Manual check

Desktop Plan: create "Minibar refill", toggle One per card, press "+" three times → three separate cards in Day, no ×3, no stepper; drag one to Maria →
one card there. Ordinary tasks still merge with the stepper.

## Resolution

- `single?: true` on `TaskTemplate` and `TeamDayTask` (shared types, `templateSchema`, the lenient backup schema, `normalizeTeam` drops
  `false`). Migration 15 `task single`: `single INTEGER NOT NULL DEFAULT 0` on `team_templates` and `team_day_tasks`; repo add/patch/insert
  and row mappers carry it; day tasks copy it from the template (`copyTemplate` spreads the template fields). Routes needed no change.
- Client: `TemplateDialog` "One per card" `Switch` + hint (always sends `single`, like `special`); `editTemplate` optimistic patch handles
  it; `taskGroups.ts` `keyOf` gives a single copy its own key, so Day, member panel and My day never group it; `TaskGroupCard` renders no
  stepper for a single task. Texts en/et/ru.
- Tests: `shared/src/team.test.ts` (normalize), `server/tests/team.planning.test.ts` (stored, copied, survives template edit and
  backup/restore), `client/src/lib/taskGroups.test.ts`, `Board.test.tsx`, `Library.test.tsx` (the toggle; the existing create test now
  also expects `single: false`), `MyDay.test.tsx`. All failed first.
