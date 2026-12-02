# 045 — Desktop: side menu becomes a hamburger menu opened by click

| Type   | Severity | Area | Size | Status | Depends on | Reported        |
| ------ | -------- | ---- | ---- | ------ | ---------- | --------------- |
| change | P2       | ui   | S    | fixed  | –          | user 2026-12-02 |

**Kickoff:** `Fix issue 045 (docs/issues/045-desktop-hamburger-menu.md) using the fix-issue skill.`

**Decision (user, 2026-12-02): not an overlay.** "make for everyone, if menu btn is clicked, it is presented like now, as part of the layout. if it is hidden layout changes. It is made to free up space." So: on desktop the hamburger toggles the existing w-56 sidebar (in the layout, content takes the full width when hidden); starts open; a NAV link click keeps it open; remembered in `localStorage` `fomka.sidebar`; aria-label closeMenu/openMenu + aria-expanded; the header shows the app name when hidden. Phone unchanged (overlay drawer). Escape and the desktop overlay of the plan below are dropped.

## Problem / request

> "I want you to make side menu on a desktop as a hamburger menu. opened by click. Admin side"

On desktop the NAV sits in a permanent left sidebar (`w-56`). It should be hidden behind a
hamburger button, like on phones, so pages get the full width.

Decisions (dispatcher): one `AppShell` serves every role, so the change applies to all roles
(admin is the one who uses desktop). Same overlay drawer at every width; no "pinned" mode.

## Evidence

- `client/src/components/layout/AppShell.tsx` `<aside className="hidden w-56 … md:flex">`: permanent desktop sidebar.
- Same file: the mobile drawer (`mobileOpen`, `md:hidden` wrapper), hamburger `Button className="md:hidden"`, app name `md:hidden`.
- `client/src/Roles.test.tsx:45`: `nav()` reads the links of the visible desktop sidebar.

## Expected

- No permanent sidebar at any width. The header always shows the hamburger (`t.nav.openMenu`) and the brand/app name (link to home).
- Click → the drawer (brand, X, NAV filtered by role) slides in over the page with the dim backdrop.
- It closes on a NAV link click, the backdrop, the X button and Escape.
- Role filtering and redirects unchanged.

## Plan

1. `ui` skill: in `AppShell.tsx` drop the desktop `<aside>`; remove `md:hidden` from the drawer wrapper, the hamburger and the header app name (rename `mobileOpen` → `menuOpen`); add an Escape key listener while open. Existing `openMenu`/`closeMenu` text, no new strings.
2. Update `Roles.test.tsx` `nav()` (open the menu first, or read the drawer) so role tests keep checking the NAV.

## Tests first

- `client/src/components/layout/AppShell.test.tsx` (new) or in `Roles.test.tsx`: "menu is closed until the hamburger is clicked" (no NAV links, then click Open menu → links), "a NAV link click closes the menu", "Escape closes the menu".

## Files likely touched

- `client/src/components/layout/AppShell.tsx`, `client/src/Roles.test.tsx`, maybe a new `AppShell.test.tsx`

## Docs to update

`docs/structure.md` (`components/layout/` line: "sidebar" → hamburger drawer; test file if added) · `ui` skill if it mentions the sidebar.

## Manual check

Desktop as admin (1234): no left sidebar, pages use the full width; hamburger top-left opens the menu; pick Team → menu closes and Team opens; reopen, press Esc / click the dim area → closes. Phone width: same as before.

## Resolution

Removed the desktop `<aside>` in `AppShell.tsx`; the drawer, hamburger and header app name now show at every width.
`mobileOpen` renamed `menuOpen`; Escape closes the drawer (keydown listener while open). Header app name is now a link to home.
Tests: new `AppShell.test.tsx` (closed until click, link click closes, Esc / X close), failed first; `Roles.test.tsx` `open()` now opens the menu so `nav()` reads the drawer.
Docs: `structure.md` AppShell line.
