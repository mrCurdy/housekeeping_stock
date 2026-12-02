# 014 — Players choose their own app theme colour

| Type    | Severity | Area | Size | Status | Depends on | Reported        |
| ------- | -------- | ---- | ---- | ------ | ---------- | --------------- |
| feature | P2       | ui   | M    | fixed  | 010        | user 2026-12-02 |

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

- **Shared:** `PALETTES` (violet · ocean · berry · forest · sunset), `THEME_PREFERENCES`, `MemberLook`, `normalizeLook` (violet/system/unknown dropped) in `team.ts`; `TeamMember.look`; `memberLookSchema` and the backup schema's `look` in `schemas.ts`; `normalizeTeam` keeps it.
- **Server:** migration 14 `team_members.look` (JSON, NULL = defaults); `lookJson`/`readLook` in `rows.ts` (insert + read, so backups carry it); `patchMember` takes `look` and **merges** it into the stored one. `PUT /me/look` (member sessions only, via the `/me` guard; zod enums → 400) → the stored look, `{}` for defaults. `/auth/me` adds `member.look` (read live via `db.team.member`). The admin's `PATCH /team/members/:id` schema doesn't accept `look`.
- **Client:** `ThemeContext` takes `PALETTES` from shared and has `bindMember(binding | null)`: while bound, theme/palette come from the member's look and the toggles call `binding.save(change)` (no `localStorage`). `AuthContext` binds `me.member.look` (save = `PUT /me/look`, the answer re-binds; failure → toast + the old look) and unbinds on logout. `useBindMemberLook`/`useOptionalToast` are no-op/null outside their providers, because several tests render `AuthProvider` bare. My day: "My colours" button in the header → `myday/LookSheet.tsx` (radio palettes with a `data-swatch` dot + name, Light · Dark · Like the phone). Profiles: a read-only `data-swatch` dot before each name. CSS: forest (hue 170, chroma 0.12) and sunset (hue 45, chroma 0.16) plus `[data-swatch]` dots; texts in en/et/ru.
- **Tests (seen failing first):** `server/tests/team.me.test.ts` "PUT /me/look stores palette and theme; /auth/me returns it; non-member → 403; bad palette → 400"; `client/src/context/ThemeContext.test.tsx` (member look over localStorage + logout restores; toggles send PUT and leave localStorage; a shared session still uses localStorage); `client/src/pages/MyDay.test.tsx` "My colours sheet picks forest".
- **Differs from the plan:** `PUT /me/look` merges (a missing field keeps its value) so a single toggle sends only what changed; contrast of the new palettes is by the same lightness rules as the others (not measured in a browser), so check them by hand.
