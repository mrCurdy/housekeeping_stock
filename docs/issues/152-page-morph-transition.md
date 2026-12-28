# 152 — Switching menu pages: containers morph, divide and merge

| Type    | Severity | Area | Size | Status | Depends on              | Reported        |
| ------- | -------- | ---- | ---- | ------ | ----------------------- | --------------- |
| feature | P2       | ui   | L    | fixed  | 073, 106, 107, 112, 113 | user 2026-12-28 |

**Kickoff:** `Fix issue 152 (docs/issues/152-page-morph-transition.md) using the fix-issue skill.`

## Problem / request

Replaces the sideways slide of #107. The user's words, translated:

> Containers should adapt in size into the containers of the newly selected menu page. Text and content
> disappear shrinking, new content appears at its new places growing. Same for filters, switches/tabs and
> headings. Everything should flow smoothly; make the page switch a bit longer than the menu opening.
>
> If the new page has more containers they divide like microbes, if fewer they merge into one.
>
> Don't forget a soft outline that reacts to the split/merge; add time if needed, we can reduce it later.
> I want the most lively interface possible.
>
> Go to the maximum on desktop; for the phone come up with something simpler, mostly one container is
> visible there.

## Evidence

- `client/src/components/layout/AppShell.tsx`: `usePageSlide`, `NavLink viewTransition`
- `client/src/styles/index.css`: the `::view-transition-*` rules
- `components/ui/Card.tsx`: nearly every container; guide rows and room tiles are hand-made ones

## Expected

- **Desktop:** old cards flow into the new ones. More cards: one divides into several; fewer: several
  merge. A soft gooey outline stretches, springs and pinches off. Old text shrinks away, new text grows at
  its place; headings, tabs and filters travel.
- **Phone:** the first visible card morphs into the new first card, old content shrinks and fades, new
  content grows in, further cards only fade. No goo, no dividing.
- Longer than the menu opening (about 600 ms), one tunable number. Reduced motion: instant.
- Kept: lazy pages (#073), header titles (#113), the cat on top and still (#112), fast repeated clicks,
  Back, scrolled pages. No layout jump and no blocked input. The goo never blurs real text.
- No animation on first load or on tabs inside one menu item. No new library.

## Plan

1. ui: `lib/morph.ts`, pure geometry (who flows into whom, spring, stretch), tested on its own.
2. ui: `lib/morphDom.ts`: picture of the old page just before React replaces it, the goo layer under the
   page, the animations. Our own FLIP, not view transitions: those freeze the page, take pictures of the
   text and can't merge shapes. Reusable for #153 (room cards).
3. ui: `components/layout/PageMorph.tsx` in `AppShell`; `data-morph` on cards, tabs and filters; the view
   transition rules go.

## Tests first

- `client/src/lib/morph.test.ts`: divide, merge, spring and stretch
- `AppShell.test.tsx`: morph on a menu click and Back, none on first load / same item / tab / reduced
  motion, nothing left behind after it or after fast clicks, phone without goo, scroll back to the top

## Files likely touched

- the three above, `AppShell.tsx`, `CatButton.tsx`, `ToastContext.tsx`, `Card.tsx`, `Tabs.tsx`,
  `DateSwitcher.tsx`, `LevelFilter.tsx`, `rooms/RoomTile.tsx`, `cleaning/CleaningTile.tsx`, `Guides.tsx`,
  `styles/index.css`

## Docs to update

Skill `ui` (animation), `docs/structure.md`, `docs/behaviour.md` (the shell).

## Manual check

- Desktop: Settings → Stock → My day/Counter → Settings: cards divide and merge, with a soft outline that
  stretches and springs; text stays sharp all the time.
- Stock → General cleaning: cards burst into the room tiles, and back.
- Headings, tabs and the date switcher travel; the cat (click "Fomka" first) stays still on top.
- Fast clicks through the menu, Back and Forward, a click on a button of the new page during the move.
- /stock scrolled down → another page: starts at the top, nothing jumps at the end; no extra scrollbar.
- All three palettes, light and dark. Too slow or too fast: `MORPH_MS` in `client/src/lib/morph.ts`.
- Phone: one card changes height, the rest fades. Reduced motion: instant.

## Resolution

- `PageMorph` (page wrapper in `AppShell`) pictures the old page in `getSnapshotBeforeUpdate` and plays the
  move after React's update, so lazy pages, Back and links in pages work the same. `usePageSlide` and all view
  transition code are gone; the cat, toasts and drawer stay live and still.
- `lib/morph.ts` (pure) and `lib/morphDom.ts` (goo layer under the page, dead copy of the old content over
  it). Only empty shapes are filtered. Everything is removed at the end, and at once on a new click or resize.
- Length: `MORPH_MS` = 900 ms, plus 220 ms in which the outline fades under the finished page.
- No fallback by feature test was needed: Web Animations work in every current browser; without them, instant.
- Phone: card into small room tiles only fades (a big card shrinking into one tile looked wrong).
- Tabs inside a menu item don't morph, as in #107.
- Tests: `lib/morph.test.ts` (9), `AppShell.test.tsx` page morph (5). Checked by eye frame by frame in headless
  Chromium only, light Aurora; there the goo ran at about 12 fps with software rendering, so a computer
  without a working GPU may stutter. Not tried in Firefox or Safari.
