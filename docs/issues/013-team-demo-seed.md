# 013 — Demo seed for the Team stage

| Type   | Severity | Area   | Size | Status | Depends on | Reported        |
| ------ | -------- | ------ | ---- | ------ | ---------- | --------------- |
| change | P2       | server | S    | fixed  | 012        | user 2026-12-02 |

**Kickoff:** `Fix issue 013 (docs/issues/013-team-demo-seed.md) using the fix-issue skill.`

## Problem / request

Stage "Team". Shared decisions for the whole stage: `docs/issues/001-team-rules-and-types.md` → "Stage decisions"; read that section first. UI rules: `ui` + `i18n` skills (all text en/et/ru, semantic colour tokens, no new libraries). The manual test session (`.claude/skills/manual-test/session.sh start --fresh`) seeds demo data with
`npm run seed`; it has no team data yet, so the user would start from an empty board.

## Evidence

- `server/src/seed/index.ts` (`seed()`, `hasData`), `server/src/seed/data.ts` (`seedData(today)`), `server/tests/seed.test.ts`.

## Expected

- `seedData(today).team`: members Anna and Maria; library: Room check-in cleaning 35, Room check-out cleaning 45,
  Reception cleaning 15, Corridor vacuum 20, Linen room order 25, Window wash (special) 40, Spa deep clean (special) 60
  (points via `suggestPoints`); schedule: Anna 8 h Mon–Fri, Maria 6 h Tue–Sat for the current month; today's tasks:
  a few assigned to each (some done for Anna, so her score isn't zero) and two unassigned; past days this month with done tasks
  so the level shows silver for one of them.
- Member PINs set by the seed (only when seeding): Anna **2001**, Maria **2002** (never equal to role PINs); printed by the seed.
- `--force` keeps role PINs as now; member PINs are reset with the members.

## Plan

1. `seed/data.ts` team part (dates relative to `today`), member PINs via `db.auth` in `seed()`.
2. Update `docs/manual-test.md` header line with the member PINs.

## Tests first

- `server/tests/seed.test.ts`: "seed creates team members, templates, a schedule and today's tasks; Anna logs in with 2001 and /me/day has tasks".

## Files likely touched

- `server/src/seed/{data,index}.ts`, `server/tests/seed.test.ts`, `docs/manual-test.md`

## Docs to update

CLAUDE.md "Commands" seed line (mentions team demo + PINs 2001/2002); `manual-test` skill PIN line.

## Manual check

`session.sh start --fresh`: Team board has tasks; Anna (2001) and Maria (2002) log in.

## Resolution

`seedData(today).team` (seed/data.ts `seedTeam`): Anna (salute "Super, Anna!" gold) and Maria (look sunset), 7 templates via `suggestPoints`, schedules for the month, done tasks on past days (Anna gold, Maria silver on 2026-11-13), today's 9 tasks (3 done for Anna, 2 unassigned). `seed()` replaces with the seed data (dropping old member PINs) and sets Anna 2001 / Maria 2002 via `db.auth`; it prints them. Tests added in `server/tests/seed.test.ts` (failed first: no team, 401 on 2001). Docs: CLAUDE.md seed line, manual-test skill and docs/manual-test.md PIN lines.
