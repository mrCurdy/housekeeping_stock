# 004 — Planning API: templates, day tasks, schedule

| Type    | Severity | Area   | Size | Status | Depends on | Reported        |
| ------- | -------- | ------ | ---- | ------ | ---------- | --------------- |
| feature | P1       | server | M    | fixed  | 003        | user 2026-12-02 |

**Kickoff:** `Fix issue 004 (docs/issues/004-planning-api.md) using the fix-issue skill.`

## Problem / request

Stage "Team" (personal housekeeper profiles, task game, planning board, schedule). Shared decisions for the whole stage are in `docs/issues/001-team-rules-and-types.md` → "Stage decisions"; read that section first. The admin's board needs routes for the task library, the day's tasks (copy, assign, move,
unassign, reorder, tick, remove) and the monthly schedule. Storage methods exist from 002.

## Evidence

- `server/src/routes/team.ts` (from 003, `allow('team')` on the mount).
- `Db.team` methods (002). Route conventions: `docs/structure.md` "API routes" (201 create, 204 delete, `found()` 404, `validateBody`).
- Existing date param validation: grep `:date` in `server/src/routes/checklist.ts`.

## Expected

All under `/team` (admin only):

- `POST /templates` → 201; `PATCH /templates/:id` (partial); `DELETE /templates/:id` → 204 (day copies stay); `PUT /templates/order { ids }`.
- `POST /days/:date/tasks { templateId, memberId?, index? }` → 201 the copy (404 unknown template; 400 archived/unknown member).
- `PATCH /days/:date/tasks/:id { memberId: string | null, index? }` → the task (assign, move, unassign, reorder).
- `PUT /days/:date/tasks/:id/done { done }` → the task (admin may tick/untick any day).
- `DELETE /days/:date/tasks/:id` → 204.
- `PUT /schedule/:memberId/:date { hours }` → `{ memberId, date, hours }` (0 = off, removed); 404 unknown member.
- Bad dates → 400 (reuse the existing date validation).

## Plan

1. Routes in `server/src/routes/team.ts` with `validateBody` and the 001 schemas; errors only via `HttpError`/`found()`.
2. Add each route to `adminOnly` in `tests/auth.test.ts`.

## Tests first

- `server/tests/team.planning.test.ts`: "copy a template into a day twice gives two tasks";
  "assign, move to another member, unassign, reorder by index"; "done sets doneAt, undone clears it";
  "template delete keeps day copies"; "schedule 8 then 0 removes it"; "unknown template 404, archived member 400, bad date 400";
  "GET /data reflects the changes for admin".

## Files likely touched

- `server/src/routes/team.ts`, `server/tests/team.planning.test.ts`, `server/tests/auth.test.ts`

## Docs to update

`docs/structure.md` API routes (`/team/*`).

## Manual check

Nothing visible yet (API only).

## Resolution

Fixed. `server/src/routes/team.ts` gained the library (`POST/PATCH/DELETE /templates`, `PUT /templates/order`), the day tasks (`POST /days/:date/tasks`, `PATCH /days/:date/tasks/:id`, `PUT …/:id/done`, `DELETE …/:id`) and `PUT /schedule/:memberId/:date`, all with `validateBody` + the 001 schemas, `dateParam` for dates and `found()`/`HttpError` for errors. Tasks may go only to an active member: an unknown or archived `memberId` → 400 on both `POST` and `PATCH` (the plan said it for POST; PATCH follows the same rule).

Tests: `server/tests/team.planning.test.ts` (8 tests, all failed with 404 before the routes existed); 9 new admin-only entries in `tests/auth.test.ts`. Docs: `docs/structure.md` API routes, routes and tests file map.
