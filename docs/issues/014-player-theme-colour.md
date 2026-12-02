# 014 — Players choose their own app theme colour

| Type    | Severity | Area | Size | Status | Depends on | Reported        |
| ------- | -------- | ---- | ---- | ------ | ---------- | --------------- |
| feature | P2       | ui   | M    | open   | 010        | user 2026-12-02 |

**Kickoff:** `Fix issue 014 (docs/issues/014-player-theme-colour.md) using the fix-issue skill.`

## Problem / request

Stage "Team". Shared decisions: `docs/issues/001-team-rules-and-types.md` → "Stage decisions"; read that first.
UI rules: `ui` + `i18n` skills.

The user: "Players can change the theme color of the app". Today the palette (violet/ocean/berry) and
light/dark/system are a per-**device** choice in `localStorage`, so on a shared hotel phone one player's
choice would leak to the next. A member's choice should belong to their profile and follow them to any device.

## Evidence

- `client/src/context/ThemeContext.tsx:6` `PALETTES`, `readStored`/`readPalette` (localStorage), `setTheme`/`setPalette`;
  `data-theme` / `data-palette` on `<html>`.
- `client/src/components/layout/PaletteToggle.tsx`, `ThemeToggle.tsx` (in the `AppShell.tsx:147` header);
  palettes in `client/src/styles/index.css` under `[data-palette]` (`--brand-c`, `--brand-h`).
- Member storage (002/012: `team_members`), `GET /me/day` (005), `/auth/me` member (003, 010).

## Expected

- `TeamMember.look?: { palette?: Palette, theme?: 'light' | 'dark' | 'system' }` (shared; `Palette` list moves to
  shared so the server can validate). Normalized: unset/default not stored. Migration (next free number) `team_members.look` JSON.
- Add two more palettes for players to pick: **forest** (green) and **sunset** (orange), light and dark, checked for contrast
  like the existing three (`ui` skill tokens).
- `PUT /me/look { palette?, theme? }` (member only, like `/me/*`) → the stored look. `/auth/me` returns `member.look`.
- While a member is logged in, `ThemeContext` uses the member's look (over the device one) and the header
  palette/theme toggles save to the profile instead of `localStorage`. Logging out returns to the device's own choice.
  Shared PIN / QR / admin / reception sessions behave exactly as today.
- My day: a small "My colours" sheet (palette swatches with names + light/dark/system), reachable from the greeting.
- Admin sees each member's palette as a dot in Profiles (read-only); admin doesn't set it.

## Plan

1. shared `Palette` + look schema → migration + repo → `PUT /me/look`, `/auth/me` → `ThemeContext` member override →
   toggles → My day sheet → new palettes CSS → texts (palette names in en/et/ru).

## Tests first

- `server/tests/team.me.test.ts`: "PUT /me/look stores palette and theme; /auth/me returns it; non-member → 403; bad palette → 400".
- `client/src/context/ThemeContext.test.tsx` (new): "member look overrides localStorage; logout restores device choice;
  toggle while member sends PUT and doesn't write localStorage".
- `client/src/pages/MyDay.test.tsx`: "My colours sheet picks forest".

## Files likely touched

- `shared/src/{team,schemas}.ts`, `server/src/db/sqlite/{migrations,team}.ts`, `server/src/routes/{me,auth}.ts`,
  `client/src/context/{ThemeContext,AuthContext}.tsx`, `components/layout/{PaletteToggle,ThemeToggle}.tsx`,
  `styles/index.css`, `pages/myday/*`, `pages/team/Profiles.tsx`, `i18n/*`

## Docs to update

`ui` skill (palettes, member look); `sqlite-db` skill (migration); `docs/behaviour.md` Team (look); `docs/structure.md`.

## Manual check

Phone as Anna: pick sunset + dark → whole app changes; log out → device colours back; log in as Maria → her own;
Anna on another browser → her sunset/dark again. Check sunset/forest readable in light and dark.

## Resolution

_(filled by the fixer)_
