# 093 — Third theme "Aurora": colours and gradient, palette button hidden in it

| Type    | Severity | Area               | Size | Status | Depends on | Reported        |
| ------- | -------- | ------------------ | ---- | ------ | ---------- | --------------- |
| feature | P2       | shared · ui · i18n | M    | fixed  | –          | user 2026-12-28 |

**Kickoff:** `Fix issue 093 (docs/issues/093-aurora-theme-colors.md) using the fix-issue skill.`

## Problem / request

> «Хочу что бы в выборе тем темная и светлая появилась ещё и эта» (docs/example.webp)

Decisions: the look only, page layout stays; in this theme the palette button disappears from the UI.
The picture (a mobile task app): background gradient lilac/pink at the top → peach → light neutral grey;
opaque white cards; near-black primary buttons; lime accent on the active chip (black text on it).

## Evidence

- `shared/src/team.ts:59` `THEME_PREFERENCES` light/dark/system; `:85` `normalizeLook` keeps only light/dark
- `client/src/context/ThemeContext.tsx:32` `readStored`, `:69` `resolved` is light/dark
- `client/src/components/layout/ThemeToggle.tsx:6` cycle order; `AppShell.tsx:162` `<PaletteToggle />`
- `client/public/theme-init.js`: knows only dark/light, and only ocean/berry (forest, sunset missing: fix too)
- `client/src/styles/index.css`: tokens on `:root` and `[data-theme='dark']`

## Expected

- Theme cycle: light → dark → aurora → system. Name: en/et "Aurora", ru «Аврора». `system` never picks aurora.
- `[data-theme='aurora']` sets every semantic token literally (no `--brand-*`/`--neutral-*`), so the
  chosen palette has no effect; `color-scheme: light`. Start: `--primary` ≈ oklch(0.22 0.005 285), white
  `--primary-fg`; `--primary-soft` lime ≈ oklch(0.86 0.11 115); contrast ≥ 4.5:1 for text.
- The gradient is visible behind the pages (header not an opaque white band); cards, dialogs, popovers,
  sidebar/drawer and sticky table cells stay opaque. `val-*` and status colours stay readable.
- Palette button not rendered in aurora; the stored palette is untouched and returns in light/dark.
- Works per device and as a member's look (`PUT /me/look { theme: 'aurora' }`), no flash on reload.

## Plan

1. shared: add `aurora` to `THEME_PREFERENCES`; `normalizeLook` keeps it.
2. ui (skill `ui`): `ThemeContext` (stored value, `resolved` type), `ThemeToggle` (order, `Sparkles` icon),
   `AppShell`/`PaletteToggle` hide, `theme-init.js`, tokens + gradient in `styles/index.css`.
3. i18n (skill `i18n`): `theme.names.aurora` in en/et/ru.

## Tests first

- `shared/src/team.test.ts`: "normalizeLook keeps the aurora theme"
- `client/src/context/ThemeContext.test.tsx`: "aurora hides the palette button and keeps the palette";
  update the existing toggle case (dark → aurora → system)

## Files likely touched

- `shared/src/team.ts`, `client/src/{context,components/layout,styles,i18n}/…`, `client/public/theme-init.js`

## Docs to update

`docs/behaviour.md` (look/themes) · `docs/structure.md` (ThemeContext, styles) · skill `ui` (themes).

## Manual check

Toggle to Aurora on desktop and phone: gradient, white cards, black buttons, no palette button; reload keeps
it; back to light → the old palette returns.

## Resolution

`aurora` added to the themes (toggle, `theme-init.js` incl. forest/sunset, en/et/ru); literal tokens and a
fixed body gradient in `styles/index.css`; `PaletteToggle` renders nothing in it. Tests: `team.test.ts`,
`ThemeContext.test.tsx`. Added the `aurora:` variant here (planned in 094): header and Login transparent,
My day's sticky band translucent with blur. Only the knob-based tokens are overridden; the rest inherit `:root`.
