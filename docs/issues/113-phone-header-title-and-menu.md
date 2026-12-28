# 113 — Phone: page title in the header instead of "Fomka"; menu styled like desktop

| Type   | Severity | Area | Size | Status | Depends on    | Reported        |
| ------ | -------- | ---- | ---- | ------ | ------------- | --------------- |
| change | P2       | ui   | M    | fixed  | 109, 110, 111 | user 2026-12-28 |

**Kickoff:** `Fix issue 113 (docs/issues/113-phone-header-title-and-menu.md) using the fix-issue skill.`

## Problem / request

> «На мобильных версиях я хочу что бы fomka заменялась на заголовок страницы, например какая комната открыта
> в Inspection, и Этаж 1 когда инвентура»
> «сделай такое же по оформлению меню как и для десктопа. а не контейнер во всю высоту со своим лого и x»

Phone only (below the desktop breakpoint); desktop unchanged.

## Evidence

- `client/src/components/layout/AppShell.tsx`: phone header shows `Brand` (`CatButton`); `PageHeader` puts
  the h1 in the page; the drawer is full height with its own logo, name and X
- `client/src/pages/Counter.tsx`, `pages/counter/RoomSwitcher.tsx`: the chosen location's name

## Expected

- The header shows the page's title in place of "Fomka": "Inspection: 302" with a room open, on Inventory
  count the chosen location's name (e.g. "Этаж 1"), otherwise the page title. The in-page h1 isn't repeated
  (one h1 per page). Long titles truncate. Tapping the title still shows the cat (111; keep its accessible
  name). No page title → "Fomka".
- The menu looks like the desktop one in every theme: a card as tall as its links (scrolls on a low screen),
  opening below the header, right corners rounded where desktop's are, no own logo or X. The header's logo
  button stays visible and closes it; so do the scrim, a link and Escape if it did before. The 101/106/110
  animations, `inert` when closed and wheel/scroll rules keep working.

## Plan

1. ui (skill `ui`): title slot on phones (as desktop's `PageTitleContext`), Counter passes the location,
   drawer markup.

## Tests first

- `AppShell.test.tsx` / `Counter.test.tsx`: "the phone header shows the page title, on Inventory count the
  location"; "the phone menu has no logo or close button and the header button closes it"

## Files likely touched

- `client/src/components/layout/{AppShell,CatButton}.tsx`, `client/src/pages/Counter.tsx`, their tests

## Docs to update

`docs/behaviour.md` (header, menu, `/counter`) · skill `ui`.

## Manual check

Phone: each page's header, open a room, switch location, open/close the menu; desktop unchanged.

## Resolution

The h1 is portalled into the header on phones too (a slot in `CatButton`); the cat button lies over it with
its old accessible name, "Fomka" shows without a title. Counter already passed the location; an unnamed one
now reads "Unnamed room". Phone header spacing is tighter so titles fit.
Phone menu: 224 px card below the header, height of its links, scrolls when low, rounded in Aurora only (as
on desktop); no logo or X. Escape did not close it before, so it still doesn't.
Tests in `AppShell.test.tsx`; the "title stays in the page on a phone" test went, `MyDay.test.tsx` adjusted.
