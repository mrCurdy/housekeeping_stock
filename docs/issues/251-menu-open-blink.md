# 251 — The opening menu blinks darker at the end of its animation

| Type | Severity | Area | Size | Status | Depends on | Reported        |
| ---- | -------- | ---- | ---- | ------ | ---------- | --------------- |
| bug  | P2       | ui   | S    | fixed  | –          | user 2026-12-28 |

**Kickoff:** `Fix issue 251 (docs/issues/251-menu-open-blink.md) using the fix-issue skill.`

## Problem / request

On a phone, the menu blinks once at the end of its opening animation: it gets darker for a moment and
then light again. Any role.

## Evidence

- `client/src/lib/menuMorph.ts`, at `MENU_MORPH_MS`: the card got `data-morph-shell="back"` (its
  background fades from transparent to surface in 200 ms) while the shape under it faded out in 160 ms.
- Two half-clear layers cover less than one opaque one, so the dim area showed through. A card pixel on
  a 390 px touch viewport went 255 -> 220 -> 255 (light) and 28,28,32 -> 27,26,28 (dark). On desktop
  the page showed through the same way, faintly (255 -> 252,245,249).

## Expected

The card stays evenly coloured to the end of the move.

## Plan

1. `ui`: on opening, take the card's box back at once; only then fade the shape under it.

## Tests first

- `client/src/components/layout/AppShell.test.tsx`: "the card is opaque before the shape under it
  fades" (phone and desktop)

## Files likely touched

- `client/src/lib/menuMorph.ts`

## Docs to update

`docs/behaviour.md` (menu, #171).

## Manual check

Phone, light and dark: open the menu and watch the end of the move.

## Resolution

The card drops `data-morph-shell` at `MENU_MORPH_MS` instead of switching to `back`; the shape's
outline and shadow still fade out under it. Verified with frame captures in headless Chromium (phone
and desktop, light and dark): no dip. Closing had no dip before and is unchanged.
