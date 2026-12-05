# 070 — Rename the "Team" page to "Dispatcher"

| Type   | Severity | Area | Size | Status | Depends on | Reported        |
| ------ | -------- | ---- | ---- | ------ | ---------- | --------------- |
| change | P2       | i18n | S    | fixed  | –          | user 2026-12-06 |

**Kickoff:** `Fix issue 070 (docs/issues/070-rename-team-dispatcher.md) using the fix-issue skill.`

## Problem / request

> "Rename 'Team' to 'Dispatcer' (use right spelling if i'm wrong)"

## Decisions (dispatcher)

- Spelling: **Dispatcher**; et **Dispetšer**, ru **Диспетчер**.
- Only the page's name: the sidebar item and the page title. Text about the people ("Team members", "Team levels",
  "No team members yet") stays. The URL `/team`, the `team` permission and code names stay.

## Evidence

- `client/src/i18n/en.ts:59` `nav.team: 'Team'`, `:586` `team.title: 'Team'`; `ru.ts:54,596` 'Команда'; `et.ts:54,583` 'Meeskond'.

## Expected

Sidebar, page title (desktop top bar and phone) and browser tab (if it uses the title) say Dispatcher / Dispetšer / Диспетчер.

## Plan

1. `i18n`: the two keys in en/et/ru. 2. Update tests that look for the "Team" nav link or heading (`grep -rn "'Team'" client/src`).
3. Docs: page name in `docs/behaviour.md` `/team` heading, `CLAUDE.md`/skills only where they quote the visible name.

## Tests first

- `client/src/pages/Team.test.tsx`: "the page is called Dispatcher" (heading); `AppShell.test.tsx` nav link "Dispatcher" for the admin.

## Files likely touched

`client/src/i18n/{en,et,ru}.ts`, tests, `docs/behaviour.md`.

## Docs to update

`docs/behaviour.md` (`/team` heading).

## Manual check

Admin: sidebar and page title say Dispatcher; switch to et/ru: Dispetšer / Диспетчер. "Team members" text unchanged.

## Resolution

Changed `nav.team` and `team.title` in en/et/ru (Dispatcher / Dispetšer / Диспетчер); the page title comes from the nav label. URL, permission, code names and "Team members" texts unchanged.
Tests: new `Team.test.tsx` case (heading and nav link), `AppShell.test.tsx` and `Roles.test.tsx` link names updated; failed first, now pass.
Docs: `docs/behaviour.md` `/team` heading.
