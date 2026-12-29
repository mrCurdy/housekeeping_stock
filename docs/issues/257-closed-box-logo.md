# 257 — The logo is one closed box

| Type   | Severity | Area | Size | Status | Depends on | Reported        |
| ------ | -------- | ---- | ---- | ------ | ---------- | --------------- |
| change | P2       | ui   | S    | fixed  | –          | user 2026-12-29 |

**Kickoff:** `Fix issue 257 (docs/issues/257-closed-box-logo.md) using the fix-issue skill.`

## Problem / request

"Replace logo here - place a closed box." The PIN screen's mark next to "Fomka" is a dark circle
with three stacked boxes (screenshot, every role). It should be one closed box (a sealed parcel)
in the same circle, and the tab icon (#252) should show the same shape on its pink tile.

## Evidence

- `client/src/components/layout/BoxesLogo.tsx`: three boxes, used only by `pages/Login.tsx`
- `client/public/favicon.svg`: an outline cube without the parcel's tape

## Expected

PIN screen: lucide `Package` in the same circle. Tab icon: the same closed box with its tape, one
outline on pink, readable at 16 px. Other icons (menu button, menu items) stay.

## Plan

1. `ui`: `BoxLogo` (lucide `Package`) replaces `BoxesLogo`; add the tape to `favicon.svg`.

## Tests first

- `client/src/pages/Login.test.tsx`: "#257: the mark next to the name is one closed box"
- `client/src/lib/favicon.test.ts`: "#257: the tab icon's box is taped shut"

## Files likely touched

- `components/layout/BoxLogo.tsx`, `pages/Login.tsx`, `public/favicon.svg`

## Docs to update

`docs/structure.md` · skill `ui`.

## Manual check

PIN screen, phone and desktop, light and dark; the browser tab (hard reload).

## Resolution

`BoxLogo` (lucide `Package`) replaces `BoxesLogo`, used only by the PIN screen (the menu button is
`BoxIcon`, unchanged). `favicon.svg` got the parcel's tape across the lid; same pink tile and ink.
Tests: `Login.test.tsx` and `favicon.test.ts` (#257). Screenshots checked: phone and desktop, light
and dark, icon at 16 and 32 px.
