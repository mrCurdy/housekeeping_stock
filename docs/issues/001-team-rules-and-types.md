# 001 — Team rules and types (shared)

| Type    | Severity | Area   | Size | Status | Depends on | Reported        |
| ------- | -------- | ------ | ---- | ------ | ---------- | --------------- |
| feature | P1       | shared | M    | fixed  | –          | user 2026-12-02 |

**Kickoff:** `Fix issue 001 (docs/issues/001-team-rules-and-types.md) using the fix-issue skill.`

## Problem / request

Stage "Team" (personal housekeeper profiles, task game, planning board, schedule). Shared decisions for the whole stage are in `docs/issues/001-team-rules-and-types.md` → "Stage decisions"; read that section first. This issue lays the pure shared layer every later issue builds on: types, zod bodies, the
points/progress/level rules and the new admin-only `team` permission.

## Stage decisions

- Admin creates **members** (one profile per housekeeper, own PIN). A member session = role
  `housekeeper` + `memberId`: housekeeper pages apply, plus **My day** `/my-day` (first in NAV).
  Shared housekeeper PIN and QR keep working without My day.
- Admin page **Team** `/team` (desktop) with tabs Plan · Schedule · Profiles. Plan = 3 columns:
  task **library** (templates) → **day** pool (copies) → one column per **scheduled member**.
  Library → day = copy; day ↔ member = move; member → day = unassign. Admin plans any day.
- **Points**: suggested 1 per minute; **special** task = ⭐ + 50 % bonus (rounded). Admin may override.
- **Monthly level** bronze → silver → gold ("golden brush"): ratio = points earned this month ÷
  points possible (scheduled minutes this month up to and including today, 1 pt/min). Bronze
  from 0, silver ≥ 60 %, gold ≥ 85 % (admin-editable: `settings.teamLevels`). Resets on the 1st.
  **Changed by 024:** the level is daily (`dayScore`, starts at Bronze each day); the month keeps only points and ⭐.
- Each member sees only their own score; the admin sees all.
- Done at once (with animation), undo the same day (member, or admin any day).
- Overload allowed, shown red. Unfinished tasks stay on their day.
- Per-player fireworks (issue 012): admin-only per member.
- Day tasks are **copies** (editing the library never rewrites history). History kept 13 months.
- Not in this stage: links to rooms/stock/checklist (kept separate on purpose).

## Evidence

- `shared/src/auth.ts:20` `PERMISSIONS`, `:65` `FIXED` (admin gets all), `DEFAULT_ROLE_PERMISSIONS`, `STAFF_PERMISSIONS` (the editable four).
- `shared/src/types.ts:95` `StockData`; `:242` `settings.saluteText` pattern; `shared/src/schemas.ts:113` settings body, `:287` `backupSchema` settings with `.catch(undefined)`.
- `shared/src/dates.ts` date helpers (`formatDate`); `shared/src/prune.ts` the prune rules pattern.

## Expected

New `shared/src/team.ts` (exported from `index.ts`):

```ts
interface TeamMember {
  id: string;
  name: string;
  archived?: true;
} // array order = display order
interface TaskTemplate {
  id: string;
  title: string;
  description: string;
  minutes: number;
  points: number;
  special?: true;
}
interface DayTask {
  id: string;
  templateId?: string;
  title: string;
  description: string;
  minutes: number;
  points: number;
  special?: true;
  memberId?: string;
  doneAt?: string; /* ISO time */
}
interface TeamData {
  members: TeamMember[];
  templates: TaskTemplate[];
  days: Record<string /*YYYY-MM-DD*/, DayTask[]>; // array order = display order; empty day not stored
  schedule: Record<string /*memberId*/, Record<string /*date*/, number /*hours*/>>;
} // missing = off
type TeamLevel = 'bronze' | 'silver' | 'gold';
const DEFAULT_TEAM_LEVELS = { silver: 60, gold: 85 }; // settings.teamLevels?: { silver, gold } (not stored when equal)
const TEAM_HISTORY_DAYS = 400;
```

Rules (pure):

- `suggestPoints(minutes, special)` → `special ? Math.round(minutes * 1.5) : minutes`.
- `dayProgress(tasks)` → `{ totalMinutes, doneMinutes, percent /*0–100 int by minutes, 0 tasks → 0*/, points /*done*/, stars /*done special*/, allDone /*≥1 task and all done*/ }`.
- `memberDay(team, date, memberId)` → that member's tasks in order; `unassigned(team, date)`.
- `memberLoad(team, date, memberId)` → `{ minutes, hours /*scheduled, 0 = off*/, over: minutes > hours*60 }`.
- `monthScore(team, memberId, today)` → `{ points, stars, possible, ratio /*0–1, capped 1*/, level }` for the month of `today` (possible counts scheduled days ≤ today).
- `levelFor(ratio, levels = DEFAULT_TEAM_LEVELS)`.
- `normalizeTeam(team)`: drops empty days, 0/invalid hours, `archived: false`, `special: false` (CLAUDE.md "only real values").
- `pruneTeam(team, today)`: drops days and schedule older than `TEAM_HISTORY_DAYS`.

Zod bodies in `schemas.ts`: `memberCreateSchema { name (1–40), pin: pinSchema }`,
`memberPatchSchema { name?, archived? }`, `templateSchema { title (1–80), description (≤300, default ''), minutes int 1–600, points int 0–10000, special? }`
(+ partial for PATCH), `dayTaskCreateSchema { templateId, memberId?, index? }`,
`dayTaskMoveSchema { memberId: string | null, index? }`, `doneSchema { done: boolean }`,
`scheduleSchema { hours: number 0–24, multiple of 0.25 }`, `teamLevelsSchema { silver 1–100, gold 1–100, silver < gold }`,
and `teamSchema` (lenient, for backups: `.catch` like the settings part) — not yet wired into `backupSchema` (issue 002 does that).

Permission `team` added to `PERMISSIONS`: admin-only (FIXED), **not** in `STAFF_PERMISSIONS`.

## Plan

1. `shared/src/team.ts` types, constants and rules above; export from `shared/src/index.ts`.
2. Zod bodies in `shared/src/schemas.ts` (next to the other bodies).
3. `team` permission in `shared/src/auth.ts`; extend `auth.test.ts`. Check nothing else enumerates
   `PERMISSIONS` in a way that breaks (grep `PERMISSIONS` in client/server: e.g. a Roles card
   listing only `STAFF_PERMISSIONS` is fine; a server test listing all may need the new entry).
4. No server, db or UI change in this issue.

## Tests first

- `shared/src/team.test.ts`: "suggestPoints: 35 min regular → 35, special → 53";
  "dayProgress: percent by minutes, stars count done specials, allDone false for no tasks";
  "monthScore: only this month, only done tasks, possible counts scheduled days up to today";
  "levelFor: 0.59 bronze, 0.6 silver, 0.85 gold, custom thresholds";
  "memberLoad: over when minutes > hours × 60"; "normalizeTeam drops empty days and 0 hours";
  "pruneTeam keeps 400 days".
- `shared/src/auth.test.ts`: "team is admin-only and not a staff permission".
- schemas: "templateSchema rejects 0 minutes", "teamLevelsSchema rejects silver ≥ gold".

## Files likely touched

- `shared/src/team.ts`, `team.test.ts`, `index.ts`, `schemas.ts`, `auth.ts`, `auth.test.ts`

## Docs to update

`docs/behaviour.md`: new "## Team" section (data model block + the rules above, short).
`docs/structure.md`: `team.ts` in the shared file map, a "Team rule" row in "Where to change X".
`auth` skill matrix: `team` row (admin only).

## Manual check

Nothing visible yet.

## Resolution

- New `shared/src/team.ts` (exported from `index.ts`): the types, `DEFAULT_TEAM_LEVELS`,
  `TEAM_LEVELS`, `TEAM_HISTORY_DAYS`, `emptyTeam`, and the pure rules `suggestPoints`,
  `dayProgress`, `memberDay`, `unassigned`, `memberLoad`, `monthScore` (optional 4th arg `levels`),
  `levelFor`, `normalizeTeam`, `pruneTeam` (both return a new object).
- `schemas.ts`: `memberCreateSchema`, `memberPatchSchema`, `templateSchema`, `templatePatchSchema`,
  `dayTaskCreateSchema`, `dayTaskMoveSchema`, `doneSchema`, `scheduleSchema`, `teamLevelsSchema`,
  lenient `teamSchema` (bad entries dropped; not yet in `backupSchema`).
- `auth.ts`: permission `team` (admin-only via `FIXED`, not in `STAFF_PERMISSIONS`).
- Tests: `shared/src/team.test.ts` (rules + schemas), `auth.test.ts` "team is admin-only…"; both
  failed first (missing module / missing permission).
- **Differs from the plan:** the day task type is `TeamDayTask`, not `DayTask`, because the checklist
  already exports `DayTask` from `types.ts` (later issues: use `TeamDayTask`). `monthScore` ratio is
  0 when nothing is scheduled (possible = 0).
- Docs: `behaviour.md` "## Team", `structure.md` file map + "Team rule" row, `auth` skill matrix.
