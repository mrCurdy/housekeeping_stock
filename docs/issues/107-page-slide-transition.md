# 107 — Switching menu items slides the page content sideways

| Type    | Severity | Area | Size | Status | Depends on | Reported        |
| ------- | -------- | ---- | ---- | ------ | ---------- | --------------- |
| feature | P2       | ui   | M    | fixed  | 101, 102   | user 2026-12-28 |

**Kickoff:** `Fix issue 107 (docs/issues/107-page-slide-transition.md) using the fix-issue skill.`

## Problem / request

> «добавь анимацию на переключение пунктов меню, содержимое страницы должно скролиться горизонтально.
> сверху вниз по меню - слева на право соответственно.»

## Evidence

- `client/src/components/layout/AppShell.tsx`: `NAV` order, the lazy route outlet in the scroll container
- `client/src/App.tsx`: routes; `team/:tab?` and the Rooms tabs are one menu item

## Expected

- Pages behave like a strip in menu order (top item = leftmost). To a lower item: old page leaves to the
  left, new one enters from the right. To a higher item: the reverse. About 300 ms. Desktop and phone,
  all themes.
- Header and menu stay still. No animation on first load, on tabs or query changes inside one menu item,
  or with `prefers-reduced-motion`.
- No horizontal scrollbar; the new page starts at the top; after it, nothing is left transformed (fixed and
  sticky elements, dialogs, the header fade and wheel forwarding keep working). Lazy pages still load and
  `RouteError` works. No new library.

## Plan

1. ui (skill `ui`): direction from `NAV` indexes; simplest is animating in the new page (View Transitions
   for old + new if it stays simple and falls back cleanly). `motion-safe:`.

## Tests first

- `AppShell.test.tsx`: "the page slides from the right going down the menu, from the left going up, and not
  on first load"

## Files likely touched

- `client/src/components/layout/AppShell.tsx`, `AppShell.test.tsx`, `client/src/styles/index.css`

## Docs to update

Skill `ui` (animation).

## Manual check

Click menu items up and down, desktop and phone; fast clicks; a page with sticky parts (/stock, /team).

## Resolution

- `AppShell`: a menu link starts a view transition (React Router `NavLink viewTransition`); `usePageSlide`
  compares `NAV` indexes, sets `data-page-slide` (`next`/`prev`) on `<html>` and puts the new page at the top.
- `styles/index.css`: old and new page move side by side for 300 ms, clipped to `main`; header and menu are
  not pictured, so they stay live and fast clicks work. The phone drawer and the toasts stay above the page.
- No slide: first load, the open menu item, tabs, reduced motion, browsers without view transitions.
  Back/Forward over a slid step slides the other way. In-page links and the logo switch without a slide.
- Tests in `AppShell.test.tsx`: direction, no slide (same item, reduced motion), scroll reset. jsdom has no
  view transitions, so the look itself is only checked by hand.
