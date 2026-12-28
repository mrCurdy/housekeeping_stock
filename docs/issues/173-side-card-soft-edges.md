# 173 — Side room card: soft edges where it scrolls

| Type   | Severity | Area | Size | Status | Depends on | Reported        |
| ------ | -------- | ---- | ---- | ------ | ---------- | --------------- |
| change | P2       | ui   | S    | fixed  | 170        | user 2026-12-28 |

**Kickoff:** `Fix issue 173 (docs/issues/173-side-card-soft-edges.md) using the fix-issue skill.`

## Problem / request

"Smooth the outline here too when scrolling, the same as under the top bar" (#102). The side room card is
its own scroll area; its content and outline are cut with a hard edge at the top and bottom.

## Evidence

- `client/src/pages/rooms/Inspection.tsx`, `StatusTab.tsx`: `sticky … overflow-y-auto`
- `client/src/styles/index.css`: `fade-top`, used by `main` in `AppShell`

## Expected

The card dissolves softly at the top and at the bottom of the panel, only where there is more to scroll that
way. Everything stays clickable. Inspection and Status.

## Plan

1. ui: a `fade-edges` utility (mask) with `data-more-above` / `data-more-below`.
2. ui: `rooms/SidePanel.tsx`, the one side panel for both tabs, sets them on scroll and on size changes.

## Tests first

- `rooms/SidePanel.test.tsx`: neither, below, both, above as it scrolls

## Files likely touched

- the above

## Docs to update

`docs/structure.md`, `docs/behaviour.md`, skill `ui`.

## Manual check

Desktop, a room with many units: soft bottom edge, both in the middle, only top at the end; none when the
card fits; Status and Inspection; dark mode.

## Resolution

- `rooms/SidePanel.tsx` + the `fade-edges` mask (1.5 rem, as under the top bar; it eases in and out). A mask
  only changes the look, so everything stays clickable.
- No mask while the card grows out of its tile (#153): it would clip the flying shape.
- While the page is at its top the panel reaches below the window, so its soft bottom edge shows once the page
  is scrolled a little (the panel's height is unchanged).
- Test: `SidePanel.test.tsx`; looked at in Chromium on Inspection.
