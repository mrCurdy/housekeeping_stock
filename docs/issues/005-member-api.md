# 005 — Member API: my day and done/undo

| Type    | Severity | Area   | Size | Status | Depends on | Reported        |
| ------- | -------- | ------ | ---- | ------ | ---------- | --------------- |
| feature | P1       | server | S    | fixed  | 004        | user 2026-12-02 |

**Kickoff:** `Fix issue 005 (docs/issues/005-member-api.md) using the fix-issue skill.`

## Problem / request

Stage "Team" (personal housekeeper profiles, task game, planning board, schedule). Shared decisions for the whole stage are in `docs/issues/001-team-rules-and-types.md` → "Stage decisions"; read that section first. A logged-in member needs their own day (today's tasks, progress, month score and level)
and to tick/untick their own tasks today. They must never see other members' tasks or scores.

## Evidence

- `req.memberId` from 003's middleware; `monthScore`, `dayProgress`, `levelFor` from 001; `settings.teamLevels`.
- `formatDate(todayLocal())` for today (CLAUDE.md: local dates).

## Expected

New router `/me` (logged in; every route needs `req.memberId` else `HttpError.forbidden`):

- `GET /me/day` → `{ member: { id, name }, date /*today*/, tasks: TeamDayTask[] /*own, in order*/, progress: dayProgress, month: monthScore, levels }`.
- `PUT /me/tasks/:id/done { done }` → the same shape as `GET /me/day` (so the client replaces its state). Only today's own tasks:
  another member's task or another day's → 404.
- A shared-housekeeper, QR or reception session → 403; admin → 403 too (admin has no member).

## Plan

1. `server/src/routes/me.ts`, mounted in `app.ts` after `requireAuth` (no `allow`: the member check is the guard; say so in a comment).
2. Uses `db.team` + shared rules only.

## Tests first

- `server/tests/team.me.test.ts`: "member sees only own tasks for today and a month score";
  "done/undo own task today updates progress and points"; "another member's task → 404";
  "yesterday's task → 404"; "shared housekeeper PIN, reception and admin → 403";
  "special done task adds a star and bonus points".

## Files likely touched

- `server/src/routes/me.ts`, `server/src/app.ts`, `server/tests/team.me.test.ts`

## Docs to update

`docs/structure.md` API routes (`/me/*`); `auth` skill (member-only routes check `req.memberId`).

## Manual check

Nothing visible yet (API only).

## Resolution

Added `server/src/routes/me.ts` (`GET /me/day`, `PUT /me/tasks/:id/done`), mounted at `/me` after `requireAuth`; a router guard answers 403 without `req.memberId`. Tests: `server/tests/team.me.test.ts` (6, seen failing first). Decision: `settings.teamLevels` does not exist yet (issue 011), so `levels` is `DEFAULT_TEAM_LEVELS` for now, with a comment marking the spot.
