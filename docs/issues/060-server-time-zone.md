# 060 — The server's "today" is UTC, so My day shows yesterday after midnight

| Type | Severity | Area        | Size | Status | Depends on | Reported        |
| ---- | -------- | ----------- | ---- | ------ | ---------- | --------------- |
| bug  | P0       | ops · server | S    | fixed  | –          | user 2026-12-03 |

**Kickoff:** `Fix issue 060 (docs/issues/060-server-time-zone.md) using the fix-issue skill.`

## Problem / request

> "when cleaner opens My day with a personal pin they still see the 2 of December instead of todays 3"

It was 01:39 EET on 3 Dec, still 2 Dec in UTC. The Docker container has no `TZ`, so Node runs on UTC.
Every server-side "today" (`todayLocal()`) is wrong for 2 h (3 h in summer) after local midnight:
My day's tasks and score, the `/data` team window, and the daily JSON snapshot name.

## Evidence

- `server/src/routes/me.ts:38`: `formatDate(todayLocal())` is the member's day, from the server clock
- `shared/src/dates.ts:21`: `todayLocal()` uses the process time zone
- `Dockerfile` runtime `ENV` and `docker-compose.yml` `environment`: no `TZ`; `.env.example` doesn't mention it

## Expected

- The container runs in the hotel's time zone: `TZ` defaults to `Europe/Tallinn` and can be changed in `.env` (Node's bundled ICU needs no tzdata).
- `GET /api/health` also returns `timeZone` (the resolved IANA zone), so a wrong zone is easy to spot.
- At 00:30 Tallinn time My day shows the new day.

## Plan

1. `Dockerfile` runtime stage: `ENV TZ=Europe/Tallinn`; `docker-compose.yml`: `TZ: ${TZ:-Europe/Tallinn}`; `.env.example`: a commented `TZ=` line explaining it is the hotel's zone and decides when "today" starts.
2. `server/src/routes/system.ts`: add `timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone` to the health answer.
3. Docs: CLAUDE.md's health-check paragraph mentions `timeZone`; `docs/behaviour.md` notes that "today" on the server comes from `TZ`.

## Tests first

- `server/tests/` (the health test file): "health reports the server time zone": `timeZone` is a non-empty string equal to `Intl.DateTimeFormat().resolvedOptions().timeZone`.
- If the fixer can run `TZ=UTC` vs `TZ=Europe/Tallinn` in one vitest process, add a `shared` test that `todayLocal()` follows `process.env.TZ`; otherwise skip it (note why).

## Files likely touched

- `Dockerfile`, `docker-compose.yml`, `.env.example`, `server/src/routes/system.ts`, a server test, `CLAUDE.md`, `docs/behaviour.md`

## Docs to update

`docs/behaviour.md` (My day / dates), CLAUDE.md (health check line)

## Manual check

After deploying: `curl -s <host>/api/health` shows `"timeZone":"Europe/Tallinn"`; between 00:00 and 02:00 local time a cleaner's My day shows the new date.

## Resolution

Docker runtime now sets `TZ=Europe/Tallinn` (Dockerfile ENV, compose `TZ: ${TZ:-Europe/Tallinn}`, documented in `.env.example`).
`/api/health` returns `timeZone`. Test in `server/tests/api.test.ts` (failed first).
No shared `todayLocal()` test: switching `process.env.TZ` inside a vitest process is unreliable. Docs: CLAUDE.md, behaviour.md.
