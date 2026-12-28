# 115 — Menu button: one bigger box that opens and closes with the menu

| Type   | Severity | Area | Size | Status | Depends on | Reported        |
| ------ | -------- | ---- | ---- | ------ | ---------- | --------------- |
| change | P2       | ui   | S    | fixed  | 110        | user 2026-12-28 |

**Kickoff:** `Fix issue 115 (docs/issues/115-menu-icon-one-box.md) using the fix-issue skill.`

## Problem / request

> «Иконку меню поменяй на один ящик побольше. и когда меню открывается сделай анимацию открывающегося ящика
> и так же при закрытии.»

Decision: the box is drawn in projection like a cube (top and two sides visible); its two top flaps open
with the menu and close with it (user 2026-12-28: «ящик должен быть как бы в проекции как куб, и верхние
две крышки открываются»).

## Evidence

- `client/src/components/layout/` `BoxesLogo` (110): three boxes rearrange; used by the menu button, login;
  `client/public/favicon.svg`

## Expected

- The menu button (phone and desktop, all themes) shows one larger box in the same round badge; label,
  `aria-expanded` and tap size unchanged. Read as a box (crate/carton) seen clearly at that size.
- Menu closed: box closed. Opening: the lid/flaps swing open, in time with the menu; closing: they shut,
  faster (about 200 ms). Instant with reduced motion, no animation on load.
- Login page and favicon keep the three stacked boxes.

## Plan

1. ui (skill `ui`): own SVG with CSS transforms; no new library.

## Tests first

- `AppShell.test.tsx`: update the 110 case: "the menu button shows a closed box, open when the menu is open"

## Files likely touched

- `client/src/components/layout/{AppShell.tsx,BoxesLogo.tsx or a new BoxIcon}`, `AppShell.test.tsx`

## Docs to update

`docs/structure.md` if a file is added · skill `ui`.

## Manual check

Open and close the menu on desktop and phone.

## Resolution

New `BoxIcon`: isometric cube, two top flaps hinged on the back-left and front-right edges, swung by
`scaleX` + `skewY` with the menu's `slide()` timing; the shaded opening shows when open. `BoxesLogo`
lost its unused open arrangement (Login, favicon unchanged). Test: `AppShell.test.tsx` box button case.
