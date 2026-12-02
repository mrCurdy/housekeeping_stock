# 024 — Levels per day instead of per month

| Type   | Severity | Area                 | Size | Status | Depends on | Reported                      |
| ------ | -------- | -------------------- | ---- | ------ | ---------- | ----------------------------- |
| change | P1       | shared · server · ui | M    | fixed  | 021        | user 2026-12-02 (manual test) |

**Kickoff:** `Fix issue 024 (docs/issues/024-daily-level.md) using the fix-issue skill.`

## Problem / request

The user: "make levels update during each day, not for the month." User decision (2026-12-02): **daily level only** — the level is
today's, starts at Bronze every morning; the month part shows only points and ⭐ (no month level, no tally of daily levels).
This replaces the stage decision "Monthly level … resets on the 1st" (`docs/issues/001-team-rules-and-types.md`).

## Evidence

- `shared/src/team.ts:245` `levelFor`, `:264` `monthScore` → `{ points, stars, possible, ratio, level }` for the month.
- `server/src/routes/me.ts` (`/me/day` → `month`), `server/src/db/types.ts` (`memberMonth`).
- Client: `pages/myday/{ScoreStrip,useMyDay}.ts(x)`, `pages/MyDay.tsx` (level-up detection), `pages/team/{Board,MemberPanel}.tsx`
  (member badges, "counted from the real today"), `pages/settings/TeamLevelsCard.tsx` (wording), `components/ui/LevelBadge.tsx`.

## Expected

- **Daily score** (shared, pure): `dayScore(team, memberId, date, levels)` → `{ points, stars, possible, ratio, level }` where
  `points`/`stars` = that member's done tasks that day, `possible` = scheduled minutes that day (1 pt/min); if the member has no hours
  that day, `possible` = the points of their assigned tasks that day; ratio capped at 1; nothing assigned and no hours → 0 (bronze).
  Same thresholds (`settings.teamLevels`, default 60/85).
- **Month part** keeps `points` and `stars` only (drop `possible`/`ratio`/`level` from it, or stop showing them; remove dead code).
- `/me/day` → `{ member, date, tasks, progress, today: dayScore, month: { points, stars }, levels }`; `PUT /me/tasks/:id/done` the same.
- **My day:** the brush badge, its % ("Today: 47 %") and "next level at 60 %" use `today`; the month strip shows month points and ⭐.
  Level-up (011, and 023 after this) triggers when **today's** level rises.
- **Admin board:** each member's badge shows **that day's** level (the board's selected day), from the same `dayScore`.
- **Settings → Team levels** card text says the thresholds are a share of the day's scheduled time.
- Seed (013) stays valid; check its test expectations about month levels and update them to daily ones.

## Plan

1. `shared/src/team.ts`: `dayScore`, slim `monthScore` → tests. 2. `routes/me.ts` + `db.team` reads (today's tasks + schedule for the day are
   already read; month read only for points/stars). 3. Client: `useMyDay` types, `ScoreStrip`, `MyDay` level-up source, `MemberPanel`/`Board`.
2. Texts (en/et/ru): "Today: {p} %", Settings wording. 5. Docs, including the 001 "Stage decisions" line (mark it changed by 024).

## Tests first

- `shared/src/team.test.ts`: "dayScore: points over scheduled minutes, capped"; "no hours → assigned points are the base"; "nothing → bronze 0";
  "custom thresholds".
- `server/tests/team.me.test.ts`: "/me/day returns today's level; month has points and stars only".
- `client/src/pages/MyDay.test.tsx`: "badge shows today's level and Today %"; "crossing 60 % of today shows level up".
- `client/src/pages/team/Board.test.tsx`: "badge is the selected day's level".

## Files likely touched

- `shared/src/team.ts` (+ tests), `server/src/routes/me.ts`, `server/src/db/{types.ts,sqlite/team.ts}`, `server/tests/{team.me,seed}.test.ts`,
  `client/src/pages/myday/*`, `client/src/pages/MyDay.tsx`, `client/src/pages/team/{Board,MemberPanel}.tsx`,
  `client/src/pages/settings/TeamLevelsCard.tsx`, `i18n/*`

## Docs to update

`docs/behaviour.md` Team (daily level), `docs/issues/001-*.md` Stage decisions (note), `docs/structure.md` if files change.

## Manual check

Phone as Maria: the badge shows today's level and "Today: N %"; finishing tasks moves it during the day and crosses Silver/Gold;
the month strip shows only points and ⭐. Admin board: badges change when you switch days.

## Resolution

- `shared/src/team.ts`: new `dayScore(team, memberId, date, levels)` → `{ points, stars, possible, ratio, level }` (possible = the
  day's scheduled minutes, or with no hours the points of the member's tasks that day; capped at 1); `monthScore` slimmed to
  `{ points, stars }` (no `levels` argument).
- `/me/day` and `PUT /me/tasks/:id/done` → `{ …, today: dayScore, month: { points, stars }, levels }`. Still targeted reads only:
  today's tasks (`memberDayTasks`) are put into the `memberMonth` result before scoring; no new `Db` method.
- Client: `useMyDay` (`today` + `month`, optimistic update of both, level-up when **today's** level rises), `ScoreStrip`
  (today's badge, "Today: N %", next level from today), `Board` badges use `dayScore` for the selected day. Texts en/et/ru:
  `myDay.todayPercent` replaces `monthPercent`; Settings → Team levels description reworded.
- Tests: `shared/src/team.test.ts` (4 `dayScore` tests, slim `monthScore`), `server/tests/team.me.test.ts` ("/me/day returns
  today's level; month has points and stars only", shapes updated), `client/src/pages/MyDay.test.tsx` ("badge shows today's
  level and Today %", "crossing 60 % of today shows level up", replacing the month one), `client/src/pages/team/Board.test.tsx`
  ("badge is the selected day's level"). All failed first.
- Seed test: the fixed date's month-level check became daily ones (today Anna has points but is still Bronze; yesterday someone
  is Gold).
