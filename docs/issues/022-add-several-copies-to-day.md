# 022 — Add several copies of a task to the day at once

| Type    | Severity | Area        | Size | Status | Depends on | Reported                      |
| ------- | -------- | ----------- | ---- | ------ | ---------- | ----------------------------- |
| feature | P1       | server · ui | S    | fixed  | –          | user 2026-12-02 (manual test) |

**Kickoff:** `Fix issue 022 (docs/issues/022-add-several-copies-to-day.md) using the fix-issue skill.`

## Problem / request

The user: "There may be several room cleanings in one day. Add a possibility to add multiple tasks with the same name."
Today the admin adds one copy per drag or "Add to day" click. User decision (2026-12-02): **quantity only** — identical copies,
no per-copy label or numbering.

## Evidence

- `client/src/pages/team/Library.tsx:145` "Add to day" icon button per library card; `teamMutations.addDayTask` waits for the server id.
- `POST /team/days/:date/tasks { templateId, memberId?, index? }` (`server/src/routes/team.ts`), `dayTaskCreateSchema` (`shared/src/schemas.ts`),
  `db.team.addDayTask`.

## Expected

- Server: `dayTaskCreateSchema` gains `count?: int 1–20`. Without `count` the reply is unchanged (201, one task). With `count` → 201
  `TeamDayTask[]`, all created in one transaction, placed consecutively at `index` (or at the end).
- Library card: "Add to day" opens a small popover: − [n] + stepper (1–20, default 1, typing allowed), "Add" (Enter), Escape closes.
  The card's ⋮/drag paths still add one. Also on a Day/member task card's ⋮ menu: **"Add another"** (one more copy of the same
  template, same owner, right after it).
- Client: `addDayTasks(date, templateId, count, memberId?, index?)` mutation awaiting the server's array.
- Texts in en/et/ru ("How many?", "Add ×{n}", "Add another").

## Plan

1. shared schema → `db.team.addDayTask` loop inside one `write()` (or a new `addDayTasks`) → route → mutation → popover → menu item.

## Tests first

- `server/tests/team.planning.test.ts`: "count 6 creates six copies in order and returns an array"; "count 0 or 21 → 400"; "no count still returns one task".
- `client/src/pages/team/Library.test.tsx`: "Add to day ×3 sends count 3 and shows three copies".
- `client/src/pages/team/Board.test.tsx`: "Add another copies the task right after it".

## Files likely touched

- `shared/src/schemas.ts`, `server/src/db/sqlite/team.ts`, `server/src/db/types.ts`, `server/src/routes/team.ts`,
  `client/src/context/stock/mutations.ts`, `client/src/pages/team/{Library,TaskCard}.tsx`, `i18n/*`, tests

## Docs to update

`docs/structure.md` API routes (`count`); `docs/behaviour.md` `/team` Plan tab.

## Manual check

Desktop Plan tab: "Add to day" on "Room check-in cleaning" → 6 → six copies in Day, total time +3 h 30 min; drag them to two
employees; ⋮ → Add another on one of them.

## Resolution

- `dayTaskCreateSchema` gains `count` (int 1–20). `POST /team/days/:date/tasks` with `count` → 201 `TeamDayTask[]`
  via the new `db.team.addDayTasks` (one `write()`, copies placed at `index`, `index+1`, … or at the end); without
  `count` the reply is unchanged (`addDayTask` now shares the same `copyTemplate` helper).
- Client: `addDayTasks(date, templateId, count, memberId?, index?)` mutation (count 1 = the old single request, so
  the body stays `{ templateId }`), placing the server's rows with `placeDayTask` in order.
- New `client/src/pages/team/AddToDay.tsx`: the library card's "Add to day" opens a popover "How many?" with
  − [n] + (1–20, default 1, typing allowed, clamped), "Add ×n"; Enter adds, Escape or a click outside closes.
- `TaskCard` ⋮ menu: "Add another" → `addDayTask(date, templateId, task.memberId, ownIndex + 1)`.
- Texts in en/et/ru: `howMany`, `fewer`, `more`, `addCount`, `addAnother`.
- Tests (all seen failing first): server `team.planning.test.ts` (count 6 order + array; 0/21/2.5 → 400 and
  unknown template with count → 404; no count → one object); client `Library.test.tsx` (×3 via + sends count 3,
  three copies in Day; typed 6 + Enter, Escape closes); `Board.test.tsx` (Add another right after it with
  `index: 1`; not offered when the task has no library template). The existing "Add to day (menu)" Board test now
  clicks "Add ×1".
- Differs from the plan: "Add another" is hidden when the task's template was deleted from the library (the server
  would 404). The library card has no ⋮ menu, so only drags still add exactly one.
