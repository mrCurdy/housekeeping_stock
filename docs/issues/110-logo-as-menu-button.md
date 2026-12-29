# 110 — The Fomka boxes logo is the menu button and rearranges as the menu opens

| Type    | Severity | Area | Size | Status | Depends on | Reported        |
| ------- | -------- | ---- | ---- | ------ | ---------- | --------------- |
| feature | P2       | ui   | M    | fixed  | 101, 106   | user 2026-12-28 |

**Kickoff:** `Fix issue 110 (docs/issues/110-logo-as-menu-button.md) using the fix-issue skill.`

## Problem / request

> «значок меню замени на лого с ящиками Fomka, а у fomka значок убери. сами ящички в логотипе/иконке поставь
> друг на друга» · «когда меню закрыто сделай три ящика друг на друге, когда открыто два внизу и один
> сверху. и анимация как они перестраиваются при открытии меню»

Screenshot (header): a ☰ button, then the round dark badge with three boxes (2 below, 1 on top) + "Fomka".

## Evidence

- `client/src/components/layout/AppShell.tsx`: header menu button with `Menu` icon, then `Brand` (badge with
  lucide `Boxes` + name, links home)
- `client/public/favicon.svg`; `client/src/pages/Login.tsx` uses the same mark

## Expected

- The menu button is the round badge with three boxes (no ☰). Same aria-label, `aria-expanded`, tap size.
- Menu closed: the three boxes are stacked in one column. Open: two below, one on top. They move smoothly
  between the two, in time with the menu (open slower, close about 200 ms); instant with reduced motion;
  no animation on page load. Desktop and phone (drawer), all themes.
- "Fomka" has no badge; it still behaves as before (111 changes the click later).
- Login page and favicon show the stacked column.

## Plan

1. ui (skill `ui`): a small own SVG component (three boxes, transforms), used by the header and login;
   redraw `favicon.svg`. No new library.

## Tests first

- `AppShell.test.tsx`: "the logo button toggles the menu and shows the arrangement for its state"

## Files likely touched

- `client/src/components/layout/AppShell.tsx` (+ a logo component), `client/src/pages/Login.tsx`,
  `client/public/favicon.svg`, `client/src/styles/index.css`

## Docs to update

`docs/structure.md` (new component file) · skill `ui`.

## Manual check

Open and close the menu on desktop and phone; browser tab icon; PIN screen.

## Resolution

New `BoxesLogo` (CSS transform transitions with the menu's `slide()`) replaces ☰; "Fomka" has no badge;
Login and `favicon.svg` show the stacked column. Test in `AppShell.test.tsx`.
Differs: the phone drawer covers the header, so its top row shows the same logo (decorative).
The badge is fully round (`rounded-full`); no change to `styles/index.css` was needed.
