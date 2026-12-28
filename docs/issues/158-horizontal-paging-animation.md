# 158 — Everything that moves sideways: day and month paging, scrolling strips, photos

| Type   | Severity | Area | Size | Status | Depends on    | Reported        |
| ------ | -------- | ---- | ---- | ------ | ------------- | --------------- |
| change | P2       | ui   | M    | fixed  | 152, 156, 157 | user 2026-12-28 |

**Kickoff:** `Fix issue 158 (docs/issues/158-horizontal-paging-animation.md) using the fix-issue skill.`

## Problem / request

"Extend the animation to every action of the menu: filters, sorting, paging (horizontal scrolling), opening
windows. So that nothing just appears and disappears any more" and "I want the interface as alive as
possible". This is the paging part. Every role, desktop and phone.

## Evidence

- `components/layout/DateSwitcher.tsx`: another day replaces the figures of Stock, Counter, Checklist and
  Dispatcher → Plan at once; so does ‹ room › on Counter and ‹ month › in `pages/team/Schedule.tsx`
- `pages/stock/OverviewCard.tsx`: the wheel writes `scrollLeft` (jumps by a notch), the frame of the
  selected day jumps, `behavior: 'smooth'` also with reduced motion
- `ui/Table.tsx`, `ui/Tabs.tsx` (Employees), Overview, Schedule: strips cut off hard at the sides
- `ui/PhotoViewer.tsx`: a slide's `left` is relative to the current photo, but the track is moved by the
  current photo too: from the second photo on the wrong one, or none, is in view

## Expected

- Another day, month or room turns like a page: later ones come from the right, earlier ones from the left,
  the old one leaves on the other side, inside its card, with the soft outline (desktop). The date text turns too.
- Another click on the way goes on from there. What doesn't depend on the day stays where it is.
- Usable at once; a figure typed before the turn is saved to its own day (#184).
- The Overview glides with inertia, also under the wheel; at its ends the wheel goes to the page (#100). Touch,
  Shift+wheel and the scrollbar stay the browser's own. The frame of the day flows to the new column.
- Strips have soft edges on a side with more behind it. Pinned names stay whole.
- Photos slide into place. Phones: no goo, no swing. Reduced motion: instant.

## Plan

1. ui: `TURN_MS` and a sideways lean in `lib/morph.ts`; a `turn` mode in `takeShot`/`playMorph` (`lib/morphDom.ts`).
2. ui: `components/ui/PageTurn.tsx` (`PageTurn`, `TurnText`); used by Stock, Counter, Checklist, Plan, Schedule.
3. ui: `lib/glide.ts` (inertial `scrollLeft`), `lib/useSideFade.ts` + the `fade-sides` utility.
4. ui: `PhotoViewer` slides placed on the track by their own index.

## Tests first

- `components/ui/PageTurn.test.tsx`: direction, still parts, a second click, room and day, phone, reduced motion
- `lib/glide.test.ts`, `lib/useSideFade.test.tsx`
- `pages/Stock.test.tsx`: a figure typed right before the turn, typing right after it
- `components/ui/ui.test.tsx`: the current photo is the one in view

## Files likely touched

- the above, `client/src/styles/index.css`

## Docs to update

Skill `ui`, `docs/structure.md`, `docs/behaviour.md`.

## Manual check

- Stock, Counter, Checklist, Dispatcher → Plan: ‹ › slowly and fast, Today, a day in the Overview; Counter ‹ room ›;
  Schedule ‹ month ›; the wheel over the Overview up to both ends; Employees tabs with many people; a guide with
  several photos. Desktop, phone, dark, reduced motion.
- Speed: `TURN_MS` in `client/src/lib/morph.ts`.

## Resolution

- `PageTurn` + a `turn` mode in `morphDom.ts`: the card stays and leans (goo on desktop), old and new content slide
  through it side by side, 750 ms (`TURN_MS`). Used by Stock, Counter (day and room), Checklist, Plan and Schedule's month.
  `TurnText` turns the date, the month and a photo's caption. Two moves never draw the same cards (`finishOthers`).
- `lib/glide.ts` moves the Overview (day and wheel) and the tab strip; `useSideFade`/`SideScroll` give the soft edges.
- The photo viewer showed the wrong photo, or none, from the second one on; fixed with the slides' place.
- Tests: `PageTurn.test.tsx` (9), `glide.test.ts` (4), `useSideFade.test.tsx` (1), `harden.stock.test.tsx` and `ui.test.tsx`
  (1 each); `Checklist.test.tsx` finds the switcher by its mark, the date is one level deeper now. Looked at in headless Chromium, desktop and phone, light, on a throwaway instance; not in Firefox or Safari.
