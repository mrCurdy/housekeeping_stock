# 252 — Tab icon: one outlined box on a pink tile

| Type   | Severity | Area | Size | Status | Depends on | Reported        |
| ------ | -------- | ---- | ---- | ------ | ---------- | --------------- |
| change | P2       | ui   | S    | fixed  | 247        | user 2026-12-28 |

**Kickoff:** `Fix issue 252 (docs/issues/252-favicon-outlined-box-pink.md) using the fix-issue skill.`

## Problem / request

"The logo in the browser tab must have one outline box, not three filled ones, and choose a pinkish
background."

## Expected

- One box drawn as line art, readable at 16px, on a soft pink rounded tile.
- The pink is fixed for every palette and theme (replaces #247's palette following).
- Good contrast on light and dark tab bars. Login logo and menu icons unchanged.

## Plan

`public/favicon.svg` alone holds the mark and its colours; remove `lib/favicon.ts`, its painting in
`ThemeContext` and `--brand-ink`.

## Tests first

`client/src/lib/favicon.test.ts`: one outlined box on pink; nothing repaints the icon.

## Docs to update

`docs/structure.md` · skill `ui`.

## Manual check

Reload the tab (hard reload if the old icon stays): one outlined box on pink, unchanged by palette
and theme, readable on a light and a dark browser.

## Resolution

An isometric box, stroke 2.6 of 32, plum `#4a1030` on pink `#f8bbd0`, with a faint rim for light tabs.
