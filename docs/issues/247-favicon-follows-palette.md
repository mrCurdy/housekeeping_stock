# 247 — Browser tab icon: readable mark in the palette's accent

| Type   | Severity | Area | Size | Status | Depends on | Reported        |
| ------ | -------- | ---- | ---- | ------ | ---------- | --------------- |
| change | P2       | ui   | S    | fixed  | –          | user 2026-12-28 |

**Kickoff:** `Fix issue 247 (docs/issues/247-favicon-follows-palette.md) using the fix-issue skill.`

## Problem / request

"Also update the icon in the browser tab, and pick a colour." The favicon is a near-black circle with thin
white outlines: on a dark browser tab the circle vanishes and the three outlined boxes are a blur at 16px.

## Evidence

- `client/public/favicon.svg`: `fill="#161619"` circle, 1.8 stroke outlines.
- `client/index.html`: the static `theme-color` already is light Aurora's `--glow-top`.
- No apple-touch-icon and no web manifest exist.

## Expected

- A filled rounded tile with three solid stacked boxes, dark ink on the accent; readable at 16px.
- The tile takes the accent of the current palette and theme (`--check-fill`) and follows a change of either.
- Static default (before the app loads): Aurora lime. Static `theme-color` unchanged.
- No URL, host, port or QR change; no new library.

## Plan

1. `ui`: `lib/favicon.ts` builds the SVG; `ThemeContext` puts it on the icon link as a `data:` URL.
2. `styles/index.css`: `--brand-ink`. `public/favicon.svg` the static default.

## Tests first

- `client/src/lib/favicon.test.tsx`: "public/favicon.svg is the default mark"; "the tab icon follows palette and theme".

## Files likely touched

- `client/public/favicon.svg`, `client/src/lib/favicon.ts`, `client/src/context/ThemeContext.tsx`, `client/src/styles/index.css`

## Docs to update

`docs/structure.md` (files) · skill `ui` (favicon sentence).

## Manual check

Switch palette and theme: the tab icon changes colour; readable on a dark and a light browser.

## Resolution

Superseded by #252 (one outlined box, fixed pink; `lib/favicon.ts` removed).


`lib/favicon.ts` draws three solid boxes on the accent tile with a faint ink rim; `ThemeContext` repaints the
icon link with the theme-color. Static SVG default updated; `theme-color` was already right. Tests: `lib/favicon.test.tsx`.
No apple-touch-icon or manifest exists, none added. `BoxesLogo` (Login) is unchanged.
