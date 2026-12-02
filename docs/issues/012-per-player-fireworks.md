# 012 — Per-player fireworks (admin sets them)

| Type    | Severity | Area | Size | Status | Depends on | Reported        |
| ------- | -------- | ---- | ---- | ------ | ---------- | --------------- |
| feature | P2       | ui   | M    | open   | 011        | user 2026-12-02 |

**Kickoff:** `Fix issue 012 (docs/issues/012-per-player-fireworks.md) using the fix-issue skill.`

## Problem / request

Stage "Team". Shared decisions for the whole stage: `docs/issues/001-team-rules-and-types.md` → "Stage decisions"; read that section first. UI rules: `ui` + `i18n` skills (all text en/et/ru, semantic colour tokens, no new libraries). The 100 % fireworks should be adjustable for each player, **by the admin only** (user decision): the text
they spell (e.g. "Super, Anna!"), the colour set and on/off. Unset = the app's salute text and theme colours.

## Evidence

- `client/src/components/Salute.tsx:9` `COLORS` (theme variables), `themeColors()`; its other users
  (`Checklist.tsx`, `Cleaning.tsx`, `counter/RoomCountList.tsx`) must not change.
- `team_members` table (002), `PATCH /team/members/:id` (003), Profiles tab (006), `GET /me/day` (005), 100 % (011).

## Expected

- `TeamMember.salute?: { text?: string (≤ SALUTE_TEXT_MAX), colors?: SaluteColors, off?: true }`;
  `SaluteColors = 'theme' | 'gold' | 'rainbow' | 'pink' | 'ocean' | 'forest'` with fixed palettes in shared (`SALUTE_PALETTES`).
  Normalized: empty text / `theme` / off false not stored.
- Migration 13: `team_members.salute` JSON (NULL). Backups carry it.
- `PATCH /team/members/:id { salute }` (admin). `GET /me/day` includes `member.salute`.
- `Salute` gets an optional `colors?: string[]` prop; default unchanged.
- Profiles tab: per member "Fireworks" editor: text (placeholder = app salute text), colour set chips, on/off, **Preview** button
  (plays it right there).
- My day 100 %: uses the member's text/colours, or nothing when off.

## Plan

1. shared types/schemas/normalize → migration 13 + repo → route → `/me/day` → `Salute` prop → Profiles editor → My day.

## Tests first

- `shared/src/team.test.ts`: "normalize drops theme/empty salute".
- `server/tests/team.members.test.ts`: "PATCH salute stored and in /me/day; housekeeper can't PATCH (403)".
- `client/src/pages/team/Profiles.test.tsx`: "fireworks editor saves text and colours"; `MyDay.test.tsx`: "off → no Salute at 100 %", "member text passed to Salute".

## Files likely touched

- `shared/src/{team,schemas}.ts`, `server/src/db/sqlite/{migrations,team}.ts`, `server/src/routes/{team,me}.ts`,
  `client/src/components/Salute.tsx`, `pages/team/Profiles.tsx`, `pages/myday/*`, `i18n/*`

## Docs to update

`sqlite-db` skill (migration 13); `docs/behaviour.md` Team (fireworks); `ui` skill (Salute colors prop).

## Manual check

Admin: Anna "Super, Anna!" gold, Maria rainbow, a third member off; Preview each. Phone as Anna/Maria: finish the day → their fireworks.

## Resolution

_(filled by the fixer)_
