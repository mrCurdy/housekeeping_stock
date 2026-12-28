# 101 — Menu opens with a slide and a staggered entrance of its links

| Type    | Severity | Area | Size | Status | Depends on | Reported        |
| ------- | -------- | ---- | ---- | ------ | ---------- | --------------- |
| feature | P2       | ui   | M    | fixed  | 097        | user 2026-12-28 |

**Kickoff:** `Fix issue 101 (docs/issues/101-menu-slide-animation.md) using the fix-issue skill.`

## Problem / request

> «добавь анимацию выдвижения меню. сначала изящно выдвигается сам контейнер одновременно заезжают лесенкой
> элементы меню. Слева направо. Плавно но быстро. Прячется заезжая всё вместе.»

Screenshot: the desktop sidebar card (Aurora).

## Evidence

- `client/src/components/layout/AppShell.tsx`: desktop `<aside>` and the phone drawer are mounted/unmounted
  with no transition

## Expected

- All themes, desktop sidebar and phone drawer (its scrim fades).
- Open: the container slides in from the left; at the same time the links slide in from the left one after
  another (ladder). Smooth and quick, about 300-350 ms in total.
- Close: container and links leave to the left together, no stagger, about 200 ms. The desktop page content
  moves smoothly with it, no jump.
- No animation on page load or navigation, none with `prefers-reduced-motion`. A closed menu is not
  focusable or read by screen readers. Quick double toggles don't get stuck.

## Plan

1. ui (skill `ui`): animation state in `AppShell`, keyframes in `styles/index.css` (`motion-safe:`).
   No new library.

## Tests first

- `client/src` AppShell/App test: "the menu toggle hides the links from the keyboard when closed and brings
  them back"; existing menu tests stay green.

## Files likely touched

- `client/src/components/layout/AppShell.tsx`, `client/src/styles/index.css`

## Docs to update

Skill `ui` (animation names).

## Manual check

☰ on desktop and phone, fast repeated taps, reload with the menu open, reduced motion.

## Resolution

- The menu stays mounted and slides with CSS transitions (no timers, no keyframes): a toggle mid-move just
  turns it around, and page load / navigation animate nothing. All of it behind `motion-safe:`.
- Desktop: the sidebar's negative margin moves it and the page together. Phone: the drawer slides, the scrim fades.
- Links: 18 ms step, 200 ms each (up to ~345 ms); on close they leave with the container (200 ms).
- Closed menu: `inert`, `aria-hidden`, `invisible`. Only the menu for the current width is rendered.
- Tests: 3 in `AppShell.test.tsx` (toggle, quick repeated toggles, phone drawer).
