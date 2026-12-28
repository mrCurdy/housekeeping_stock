# 094 — Aurora: pill shapes, larger radii, Manrope font

| Type    | Severity | Area | Size | Status | Depends on | Reported        |
| ------- | -------- | ---- | ---- | ------ | ---------- | --------------- |
| feature | P2       | ui   | S    | fixed  | 093        | user 2026-12-28 |

**Kickoff:** `Fix issue 094 (docs/issues/094-aurora-shapes-font.md) using the fix-issue skill.`

## Problem / request

> Aurora should repeat the look of docs/example.webp, shapes and font included (layout stays).

In the picture: pill buttons, chips, tabs and single-line fields; very round cards; a geometric font.
Plus Jakarta Sans (closest) has no basic Cyrillic on Google Fonts, so use **Manrope**.

## Evidence

- `client/src/styles/index.css`: `--radius-scale`, `--font-user` on `:root`
- `client/src/components/ui/Button.tsx` sizes (`rounded-md/lg`), `Input.tsx` `fieldClass`, `Tabs.tsx`
- `client/index.html`: Google Fonts link loads Inter only

## Expected

Only in aurora (light and dark look exactly as before):

- cards/dialogs clearly rounder (`--radius-scale` ≈ 2); buttons, single-line inputs/selects, tabs pill-shaped
  (textareas and tall multi-line controls not); round icon buttons.
- font Manrope with Inter as fallback; nothing clipped or wrapped badly in narrow table cells and phone rows.

## Plan

1. ui (skill `ui`): `@custom-variant aurora` in `styles/index.css`, override `--radius-scale`/`--font-user`
   in the aurora block, `aurora:` classes in the UI kit (not in pages); add Manrope to the font link.

## Tests first

- none meaningful in jsdom (CSS only): existing UI tests stay green.

## Files likely touched

- `client/src/styles/index.css`, `client/index.html`, `client/src/components/ui/{Button,Input,Select,Tabs}.tsx`

## Docs to update

Skill `ui` (the `aurora:` variant).

## Manual check

Aurora on phone width in Russian: Stock table, Rooms, Team board — shapes, font, nothing cut off.

## Resolution

- Aurora token block: `--radius-scale: 2`, Manrope with Inter fallback; Manrope added to the font link.
- `aurora:rounded-full` on `Button`, `fieldClass` (inputs, selects, room switcher) and `Tabs`; `Textarea` stays `aurora:rounded-md`.
- Beyond the plan: `Table` wrapper gets `aurora:rounded-b-lg` (cells stay inside round cards); the Login PIN field (a raw input in a page) gets the pill class.
- No new tests (CSS only, per the issue); full check green. Looks not verified in a browser.
