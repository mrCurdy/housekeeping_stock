# 246 — The done/success green ignores the palette

| Type   | Severity | Area | Size | Status | Depends on | Reported        |
| ------ | -------- | ---- | ---- | ------ | ---------- | --------------- |
| change | P2       | ui   | S    | fixed  | –          | user 2026-12-28 |

**Kickoff:** `Fix issue 246 (docs/issues/246-success-green-per-palette.md) using the fix-issue skill.`

## Problem / request

"Replace the green colour here with a more suitable one for each theme and palette, save it into the
system." Screenshot: Tasks page, Graphite (sand accent), light: the card progress bar, the left
stripe of done rows and "Done 17:22" are one plain saturated green that clashes with the palette.

## Evidence

- `client/src/styles/index.css`: `--success` / `--success-soft` are set only on `:root` and
  `[data-theme='dark']`; the palette blocks never override them.

## Expected

- Each palette × theme has its own `--success` / `--success-soft`, harmonised with it.
- Success text ≥ 4.5:1 and bar/stripe ≥ 3:1 where they are used; clearly apart from warning,
  danger, primary and the accent.
- Room status colours (`--status-green`, chosen by the user as data) stay.

## Plan

1. `ui`: tokens in `styles/index.css` only; components keep the semantic `success` utilities.
2. Docs: `docs/behaviour.md` (values), `ui` skill (palette tokens).

## Tests first

- `client/src/styles/palettes.test.ts`: own success per look, contrast, distance from the others.

## Files likely touched

- `client/src/styles/index.css`, `client/src/styles/palettes.test.ts`

## Resolution

`--success` / `--success-soft` are now set per palette × theme in `styles/index.css` (values in
`docs/behaviour.md`); no component changed. `--status-green` (room statuses, user data) is unchanged.
Tests: three new cases in `styles/palettes.test.ts`. Checked by screenshots of the checklist in all six.
