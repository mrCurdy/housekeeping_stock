# 150 — Aurora is the base look, three palettes, the old themes go

| Type   | Severity | Area               | Size | Status | Depends on | Reported        |
| ------ | -------- | ------------------ | ---- | ------ | ---------- | --------------- |
| change | P2       | shared · ui · i18n | M    | fixed  | –          | user 2026-12-28 |

**Kickoff:** `Fix issue 150 (docs/issues/150-aurora-three-palettes.md) using the fix-issue skill.`

## Problem / request

The user wants the Aurora look to be the only design, in three palettes (Aurora, Lagoon, Graphite),
each later in light and dark (all roles). The old light theme, the `system` setting and the palettes
Violet, Ocean, Berry, Forest, Sunset go. Task A of `docs/plan-aurora-palettes.md`; dark variants are 151.

## Evidence

- `shared/src/team.ts`: `PALETTES` violet…sunset, `THEME_PREFERENCES` light/dark/aurora/system
- `client/src/styles/index.css`: `[data-theme='aurora']` beside the `--brand-*` knob tokens

## Expected

- Themes `light` | `dark`, default light. Palettes `aurora` (default) | `lagoon` | `graphite`.
- Stored old values (member looks, backups, `localStorage`) silently fall back to light Aurora.
- Light Aurora tokens on `:root`; a palette changes only the gradient and the accent
  (Aurora lilac → peach + lime, Lagoon sky → mint + teal, Graphite grey + sand).
- Aurora shapes and font everywhere; both header toggles always shown.

## Plan

1. shared: the two lists, `normalizeLook` stores only differences from the defaults. No migration.
2. `ThemeContext` (no `matchMedia`), `ThemeToggle`, `PaletteToggle`, `theme-init.js`.
3. `index.css` and the `aurora:` classes (UI kit, `roomColors`, `tiles`, pages).
4. Palette dots, `theme-color`, favicon, seed, i18n en/et/ru, docs, `ui` skill.

## Tests first

- `shared/src/team.test.ts`: normalizeLook defaults and old values
- `client/src/context/ThemeContext.test.tsx`: toggles, old values, `theme-init.js`
- `client/src/lib/roomColors.test.ts`: two token sets, no `aurora:` classes
- `server/tests/team.me.test.ts`: `PUT /me/look`

## Files likely touched

See Plan.

## Docs to update

`docs/behaviour.md` · `docs/structure.md` · skill `ui`.

## Manual check

The three palettes on phone and desktop (Stock, checklist, statuses, cleaning, My day, dispatcher,
PIN screen); a member with an old palette logs in; reload doesn't flash another look.

## Resolution

Aurora tokens are on `:root`; the old light theme, knobs, `system` and five palettes are gone; `aurora:` classes are unconditional.
Dark until #151: the old dark tokens written out as literals with a neutral primary; the palette shows no difference in dark.
Palette gradient rules are scoped to `[data-theme='light']`; #151 adds the dark ones. No migration: `normalizeLook` drops old values.
Tests: team, ThemeContext (+ theme-init.js), roomColors, team.me; `Cleaning.test.tsx` now expects the thin `/45` border.
