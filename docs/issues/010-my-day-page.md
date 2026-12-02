# 010 — My day page (mobile) for a member

| Type    | Severity | Area | Size | Status | Depends on | Reported        |
| ------- | -------- | ---- | ---- | ------ | ---------- | --------------- |
| feature | P1       | ui   | M    | fixed  | 005, 006   | user 2026-12-02 |

**Kickoff:** `Fix issue 010 (docs/issues/010-my-day-page.md) using the fix-issue skill.`

## Problem / request

Stage "Team". Shared decisions for the whole stage: `docs/issues/001-team-rules-and-types.md` → "Stage decisions"; read that section first. UI rules: `ui` + `i18n` skills (all text en/et/ru, semantic colour tokens, no new libraries). A housekeeper logged in with their own PIN lands on **My day** (phone): a greeting with their name,
their score at the top, a progress scale and today's tasks. Tapping "Done" moves the scale; at the end it shows
the total time and 100 %. Counter and Cleaning stay in the menu after it. (Animations and levels' looks: 011.)

## Evidence

- `GET /me/day`, `PUT /me/tasks/:id/done` (005); `/auth/me` → `member` (003).
- `client/src/context/AuthContext.tsx` (`useAuth()`), `AppShell.tsx` `NAV` + `homePath` (first allowed entry = home).
- CLAUDE.md: pages never redirect by role; NAV and AppShell do it.

## Expected

- `useAuth()` also returns `member?: { id, name }`.
- NAV entry **My day** (`/my-day`) **first**, shown only for member sessions (a `needsMember` flag on `NavItem`, checked
  where `perm` is checked, so `homePath` picks it and others are redirected from it).
- Page (phone first, ~390 px, no sideways scroll, targets ≥ 44 px):
  - greeting by time of day: "Good morning, Anna" / afternoon / evening;
  - top score strip: month points, ⭐ stars, level name (bronze/silver/golden brush) and the month % (plain for now);
  - progress scale: done minutes / total, percent; when all done: "All done · 6 h 20 min · 100 %";
  - task cards in order: title, description, minutes, points, ⭐ if special; big **Done** button; done cards show ✓ and **Undo**;
  - empty state "No tasks for you today yet".
- Optimistic toggle, server answer replaces state; failure → toast and reload (like `send`). Refresh every 15 s
  (same interval as `StockContext`), and on focus.

## Plan

1. `AuthContext` member + `AppShell` `needsMember`; `Roles.test.tsx` cases.
2. `pages/MyDay.tsx` + `pages/myday/` (`useMyDay` hook, `ScoreStrip`, `ProgressScale`, `TaskCard`); texts.

## Tests first

- `client/src/pages/MyDay.test.tsx`: "greets the member by name"; "Done sends PUT and moves the percent";
  "Undo sends done false"; "all done shows total time and 100 %"; "empty state".
- `client/src/Roles.test.tsx`: "member session lands on /my-day, NAV first, Counter and Cleaning follow";
  "shared housekeeper session has no My day and is redirected from /my-day".

## Files likely touched

- `client/src/context/AuthContext.tsx`, `components/layout/AppShell.tsx`, `App.tsx`, `pages/MyDay.tsx`, `pages/myday/*`, `i18n/*`

## Docs to update

`ui` skill "Page files"; `auth` skill (client: `member`, `needsMember`); `docs/structure.md`; `docs/behaviour.md` Pages: `/my-day`.

## Manual check

Phone (or 390 px): log in as Anna (2001) → My day with greeting; tick tasks, undo one; finish all → 100 % with total time;
menu shows Counter and Cleaning after My day; shared PIN 1111 has no My day.

## Resolution

- `AuthContext` keeps `{ role, member? }` from `GET /auth/me`; after a PIN login it asks `/auth/me` for the member (the login reply has only the role; on failure the session has no member).
- `AppShell`: `NavItem.needsMember`, checked with `perm` in one `useAllowed()` (sidebar, `homePath`, the redirect). **My day** `/my-day` is the first NAV entry (icon `Sun`), so a member lands on it; the shared housekeeper / QR is redirected from it.
- `pages/MyDay.tsx` + `pages/myday/`: `useMyDay` (own state from `/me/day`, `POLL_MS` + focus, skipped while a done/undo is pending; optimistic `setDone` with `dayProgress`, the server answer replaces it, failure → toast `common.notSaved` + reload), `ScoreStrip`, `ProgressScale` (`role="progressbar"`), `TaskCard` (`role="article"`, Done / ✓ + Undo, `size="lg"` = 48 px). Greeting: morning < 12, afternoon < 18, evening after.
- Texts `nav.myDay` and `myDay.*` in en/et/ru (levels: Bronze/Silver/Golden brush; Pronkshari/Hõbehari/Kuldhari; Бронзовая/Серебряная/Золотая щётка).
- Tests: `client/src/pages/MyDay.test.tsx` (5) and two new cases in `client/src/Roles.test.tsx`; all 7 failed first (no NAV entry/page). `mockApp` takes an optional `member`.
