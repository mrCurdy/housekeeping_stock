# 065 — Day templates: storage, API and StockContext

| Type    | Severity | Area                      | Size | Status | Depends on | Reported        |
| ------- | -------- | ------------------------- | ---- | ------ | ---------- | --------------- |
| feature | P2       | shared · db · server · ui | M    | fixed  | –          | user 2026-12-06 |

**Kickoff:** `Fix issue 065 (docs/issues/065-day-templates-storage.md) using the fix-issue skill.`

## Problem / request

> "I want to make 'Day' template option. Add btns to the Day container header, save as template, choose template. If template is chosen, on the bottom edit and delete template. each template should have a name. For example in one template we have tasks with reduced time, in another more general cleanings and so on."

This issue is the data layer; the UI is #066. Admin only (`team` permission, like the rest of the board).

## Decisions (user, 2026-12-06)

- **Save** stores every task of the day (Day pool + assigned, Day order) as its own copy (title, description, minutes, points, special, single, kind, templateId), **without** `memberId`, `doneAt`, `roomId`.
- **Choose** replaces the day's open tasks (done ones stay), all chosen tasks go to the Day pool unassigned (same rule as `copyDayToNext`), and the day remembers the chosen template.
- **Edit** = rename and/or "update from this day" (overwrite the template's tasks with the day's current tasks, same snapshot rule).
- **Delete** removes the template; days that pointed to it forget it. Day copies already planned stay.

## Evidence

- `server/src/db/sqlite/team.ts:213` `copyDayToNext`: the replace-open-keep-done rule to reuse.
- `shared/src/team.ts:151` `TeamData` (also the backup format); `server/src/db/sqlite/migrations.ts` (21 migrations); routes in `server/src/routes/team.ts:41,142`.
- `client/src/context/stock/mutations.ts:854` `copyDayToNext`: the mutation pattern.

## Expected

- `TeamData.dayTemplates: { id, name (1–60, trimmed, unique case-insensitive), tasks: DayTemplateTask[] }[]` (in creation order) and `TeamData.dayTemplateOf: Record<date, templateId>`; zod schemas; `normalizeTeam` drops pointers to missing templates; old backups without them load as empty.
- Migration 22: `team_day_templates (id, name, pos, tasks JSON)`, `team_day_template_of (date PK, template_id)`.
- Routes (`allow('team')`): `POST /team/day-templates { name, date }` (snapshot; also marks `date`) · `PATCH /team/day-templates/:id { name?, fromDate? }` · `DELETE /team/day-templates/:id` · `POST /team/days/:date/apply-template { templateId }` → the day's tasks. Name taken → 400 `details.nameTaken`; missing → 404.
- `StockContext`: `saveDayTemplate`, `editDayTemplate`, `removeDayTemplate`, `applyDayTemplate` (waits for the server, like `copyDayToNext`).

## Plan

1. `shared` types/zod → 2. `sqlite-db` migration + repo methods (`db/types.ts`, `db/sqlite/team.ts`, backup load/save) → 3. routes (`auth`: `allow('team')`) → 4. mutations. No UI.

## Tests first

- `server/tests/team.test.ts`: "saves a day as a named template without people, done state or rooms"; "applying a template replaces open tasks, keeps done ones and marks the day"; "rename, update from day and delete (day forgets it)"; "a taken name is 400"; "housekeeper gets 403".
- `shared` normalize test: "a day pointing to a missing template is dropped".
- backup round-trip keeps `dayTemplates` and `dayTemplateOf`.

## Files likely touched

`shared/src/team.ts` (+ schemas), `server/src/db/{types.ts,sqlite/migrations.ts,sqlite/team.ts}`, `server/src/routes/team.ts`, `client/src/context/stock/mutations.ts`, tests.

## Docs to update

`docs/behaviour.md` (Team data model, storage), `docs/structure.md` (routes).

## Manual check

Covered with #066.

## Resolution

- `shared`: `DayTemplate`/`DayTemplateTask`, optional `TeamData.dayTemplates` / `dayTemplateOf` (omitted when empty, so old data and backups need no change), zod input + backup schemas, `normalizeTeam` drops dangling day pointers.
- Migration 22 (`team_day_templates`, `team_day_template_of`), repo `saveDayTemplate` / `patchDayTemplate` / `removeDayTemplate` / `applyDayTemplate`; `copyDayToNext` and apply share one replace-open helper; `team_day_template_of` is pruned with the team days.
- Routes as planned; apply returns `{ tasks }` like copy-to-next. Editing with `fromDate` does not re-mark that day.
- `StockContext`: save/edit throw on server errors (so #066 can show `nameTaken`), remove/apply wait for the server.
- Tests: `server/tests/team.dayTemplates.test.ts` (new), storage round-trip in `team.storage.test.ts`, `shared/src/team.test.ts`, `client/.../mutations.test.ts`; all seen failing first.
