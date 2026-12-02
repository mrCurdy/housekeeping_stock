# 046 — Menu button before the Fomka logo; the logo doesn't move

| Type   | Severity | Area | Size | Status | Depends on | Reported        |
| ------ | -------- | ---- | ---- | ------ | ---------- | --------------- |
| change | P2       | ui   | S    | fixed  | 045        | user 2026-12-02 |

**Kickoff:** `Fix issue 046 (docs/issues/046-menu-button-before-brand.md) using the fix-issue skill.`

## Problem / request

> "place menu logo before Fomka logo, and keep logo same with open and closed menu"

Screenshot (desktop, dark, admin, sidebar open): the sidebar's top row has the Fomka brand (icon tile
+ "Fomka"); the ☰ button sits to its right, in the content header. Closing the menu replaces the
brand with a plain-text "Fomka" in the header, so the logo jumps and changes.

## Evidence

- `client/src/components/layout/AppShell.tsx:140-141`: desktop `<aside>` starts with `<Brand>`.
- `AppShell.tsx:171-185`: header has ☰, then a text-only `t.appName` link shown only when the sidebar is hidden.
- `AppShell.tsx:211`: `Brand` (icon tile + name, `border-b`, `px-5`).

## Expected

- Desktop: the top-left reads `☰  [icon] Fomka`, in the same place and look whether the sidebar is open or closed.
- Simplest layout: one full-width top bar (☰, `Brand`, spacer, language/palette/theme/logout); below it the sidebar (NAV only, toggled) and the main area. No text-only app name any more.
- Phone: the top bar shows ☰ + the same brand; the drawer keeps its own brand + X (or drops the brand; fixer's choice, keep it tidy).
- Behaviour from #045 unchanged (toggle, remembered, link click keeps it open, aria labels).

## Plan

1. `ui` skill: restructure `AppShell.tsx` as above; `Brand` gets a variant without its own `border-b`/`h-14` box when it sits in the top bar. Semantic tokens only, no new text.

## Tests first

- `client/src/components/layout/AppShell.test.tsx`: "the brand link stays in the header when the sidebar is hidden" (the same brand link—name `Fomka`—before and after the toggle, and the menu button comes before it in DOM order).

## Files likely touched

- `client/src/components/layout/AppShell.tsx`, `AppShell.test.tsx`

## Docs to update

`docs/structure.md` AppShell line if its description changes.

## Manual check

Desktop as admin: ☰ sits left of the Fomka logo; toggle the menu several times: the logo never moves or changes. Phone: ☰ + logo in the top bar, drawer as before.

## Resolution

AppShell is now a full-width top bar (☰, Brand, switchers, logout) above the sidebar (NAV only) and main area.
`Brand` is a plain icon + name link in the bar; the text-only app name is gone.
Phone: the drawer drops its brand and keeps just the X (the top bar already shows the brand).
Test: "the brand link stays in the header when the sidebar is hidden" (failed first: two Fomka links).
