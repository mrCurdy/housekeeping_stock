# 191 — With npm run dev the photo viewer closes at once

| Type | Severity | Area | Size | Status | Depends on | Reported             |
| ---- | -------- | ---- | ---- | ------ | ---------- | -------------------- |
| bug  | P2       | ui   | S    | open   | –          | fixer 157 2026-12-28 |

**Kickoff:** `Fix issue 191 (docs/issues/191-photo-viewer-strictmode.md) using the fix-issue skill.`

## Problem / request

Only with `npm run dev`: a tapped guide photo opens and closes in the same moment. The production build is fine.

## Evidence

- `PhotoViewer.tsx`, the history effect: StrictMode runs it twice; the cleanup's `history.back()` answers later with a
  `popstate`, which the second run takes for the phone's back gesture. Same kind as 123.

## Expected

The viewer stays open in dev too; Back closes it, and no extra history entry is left.

## Plan

1. ui: ignore the `popstate` of the viewer's own `history.back()`.

## Tests first

- `PhotoViewer.test.tsx`: "stays open under StrictMode"

## Files likely touched

- `client/src/components/ui/PhotoViewer.tsx`

## Docs to update

none

## Manual check

`npm run dev`: open a guide photo, close it with ×, Esc and Back.

## Resolution

_(filled by the fixer)_
