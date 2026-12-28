# 112 — The sliding page covers the cat for a moment

| Type | Severity | Area | Size | Status | Depends on | Reported            |
| ---- | -------- | ---- | ---- | ------ | ---------- | ------------------- |
| bug  | P2       | ui   | S    | fixed  | 111        | reviewer 2026-12-28 |

**Kickoff:** `Fix issue 112 (docs/issues/112-cat-above-page-slide.md) using the fix-issue skill.`

## Problem / request

Clicking a menu item while the cat is shown lets the page slide (107) cover it for about 300 ms.

## Evidence

- `client/src/components/layout/CatButton.tsx`: the portalled picture has no `view-transition-name`
  (the `ui` skill's rule for fixed elements outside `main`)

## Expected

- The cat stays above the sliding pages and doesn't move with them.

## Plan

1. ui (skill `ui`): the same treatment as toasts and the drawer.

## Tests first

- none meaningful in jsdom (no view transitions): existing tests stay green.

## Files likely touched

- `client/src/components/layout/CatButton.tsx`, `client/src/styles/index.css`

## Docs to update

None.

## Manual check

Click "Fomka", then a menu item.

## Resolution

The cat picture has `view-transition-name: cat`, with the same `::view-transition-*` rules as the
toasts and the drawer. No new test (jsdom has no view transitions); existing tests stay green.
