# 151 — Dark Aurora, Lagoon and Graphite

| Type   | Severity | Area | Size | Status | Depends on | Reported        |
| ------ | -------- | ---- | ---- | ------ | ---------- | --------------- |
| change | P2       | ui   | S    | fixed  | 150        | user 2026-12-28 |

**Kickoff:** `Fix issue 151 (docs/issues/151-aurora-dark-palettes.md) using the fix-issue skill.`

## Problem / request

The user wants the three palettes in dark too: six looks. Task B of `docs/plan-aurora-palettes.md`.
Until now dark is the old neutral theme and the palette changes nothing there.

## Evidence

- `client/src/styles/index.css`: `[data-theme='dark']` holds the old tokens; palette rules are scoped to `light`.

## Expected

- Dark tokens: cards `#1C1C20`, second surface `#26262B`, border `#34343B`, text `#F2F2F4` / `#A8A8B2`,
  a light main button with dark text; statuses green `#1F3524`/`#8FDB9A`, yellow `#3A3016`/`#E9CB6A`,
  red `#3D2022`/`#FF9C9C`, the other seven alike; names with no translation `#9AA8C7`.
- `[data-theme='dark'][data-palette=…]`: gradient and accent only. Aurora plum → warm brown (lime
  `#C9D77A`), Lagoon dark blue → sea (teal), Graphite near black (sand).
- Text contrast ≥ 4.5:1 in all six; `color-scheme: dark`.

## Plan

`styles/index.css` only: dark tokens, the gradient on `body` for both themes, palette rules for dark.

## Tests first

- `client/src/styles/palettes.test.ts`: the six token sets, contrast computed from the CSS.

## Files likely touched

`client/src/styles/index.css`, the test.

## Docs to update

`docs/behaviour.md` · skill `ui` · `docs/manual-test.md` (M14).

## Manual check

The six looks on phone and desktop (Stock, inventory, checklist, statuses, cleaning, My day,
dispatcher, PIN screen); reload doesn't flash another look.

## Resolution

Dark tokens are hex in `[data-theme='dark']`; `body` paints the gradient in both themes; three dark palette rules.
`--primary-soft` in dark is a dark tint of the accent (text sits on it); the bright accent is `--ring` and `--accent` (ticked checkboxes).
The contrast test also caught light Graphite's muted text on the gradient top (4.27): `--glow-top` 0.82 → 0.84.
Tests: `styles/palettes.test.ts`. The browser bar `theme-color` stays Aurora lilac in every look.
