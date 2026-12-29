# 154 — The browser bar colour stays Aurora lilac in every palette and in dark

| Type | Severity | Area | Size | Status | Depends on | Reported              |
| ---- | -------- | ---- | ---- | ------ | ---------- | --------------------- |
| bug  | P2       | ui   | S    | fixed  | 150, 151   | dispatcher 2026-12-28 |

**Kickoff:** `Fix issue 154 (docs/issues/154-theme-color-palette.md) using the fix-issue skill.`

## Problem / request

On a phone the browser's own bar is coloured by `<meta name="theme-color">`. It is always Aurora's lilac
(`#e8bfe6`), also with Lagoon or Graphite and in dark, where it is a bright strip over a dark page.

## Evidence

- `client/index.html:7`: a fixed `theme-color`; nothing in `client/src` changes it.
- `client/src/styles/index.css`: the top of the body gradient is `--glow-top`, set per palette and theme.

## Expected

The bar has the colour of the top of the page in all six looks, follows a palette or theme switch at once,
and is right after a reload.

## Plan

1. ui (skill `ui`): where `ThemeContext` sets `data-theme`/`data-palette`, set the meta tag's `content`
   from the computed top colour. No second list of raw colours.

## Tests first

- `client/src/context/ThemeContext.test.tsx` (new, or next to the existing theme tests): "theme-color
  follows the palette and the theme"

## Files likely touched

- `client/src/context/ThemeContext.tsx`, `client/index.html`

## Docs to update

Skill `ui` (Palettes).

## Manual check

Phone browser: switch the three palettes in light and dark, then reload: the bar matches the page's top.

## Resolution

`ThemeContext` sets the `theme-color` meta from the computed `--glow-top` after each theme or palette change (first render included). `index.html` unchanged (value before the app starts); no second colour list.
Test: `ThemeContext.test.tsx` "#154" (computed style stubbed: jsdom loads no CSS).
