# 021 — My day: bigger stars that fly to the total; done tasks fall to the bottom

| Type   | Severity | Area | Size | Status | Depends on | Reported                      |
| ------ | -------- | ---- | ---- | ------ | ---------- | ----------------------------- |
| change | P1       | ui   | M    | fixed  | 020        | user 2026-12-02 (manual test) |

**Kickoff:** `Fix issue 021 (docs/issues/021-my-day-star-flight-and-done-tasks-sink.md) using the fix-issue skill.`

## Problem / request

Manual test on the phone (`/my-day`, see the screenshot description in issue 020). The user: "Make Stars bigger and add
animation: when a special task is done, the star flies to the top, where the total star amount is shown. Make done tasks fall down."
Today the special task's star is a small icon at the card's top right (`TaskCard.tsx:62,76`); the total is a 16 px star + count in the
score card (`ScoreStrip.tsx:28`); 011 added a star burst on the card. Done cards stay where they were in the list.

## Evidence

- `client/src/pages/myday/TaskCard.tsx:62,76` (`Star` icons), `ScoreStrip.tsx:28` (`h-4 w-4` star + count),
  `client/src/pages/MyDay.tsx` (list order = `day.tasks`), `client/src/lib/motion.ts` (reduced-motion check, count-up),
  animations in `client/src/styles/index.css` (011: float, burst, shine).
- 020: the progress bar is now sticky at the top; the score card is below the greeting.

## Expected

- **Bigger stars:** the card's special star about 28 px (still `fill-warning text-warning`), the total in the score card about 24 px with a
  larger count. Tap targets unchanged.
- **Star flight:** on Done of a special task, a star (same size as the card's) flies in an arc from the card to the score card's star
  total (~700 ms, ease-out, slight scale-down and spin), then the total pops (scale 1 → 1.25 → 1) and its count increments **when the star
  lands**. Implementation: measure both elements (`getBoundingClientRect`), render one fixed-position star in a portal, animate with the Web
  Animations API or a CSS custom-property keyframe; no library. If the total is scrolled out of view, the star flies to the top edge of the
  screen. Undo: no flight, the count goes down at once. Several quick Done taps: each its own star.
- **Done tasks fall down:** the list shows open tasks first (in plan order), then done tasks (in the order they were done, newest last).
  On Done the card slides down to its new place (FLIP: measure before/after, animate `transform`, ~400 ms); on Undo it rises back.
  The admin's planned order on the server doesn't change (sorting is display only, in My day).
- `prefers-reduced-motion`: no flight, no sliding; the order and counts change at once.
- The existing "+N" float and star burst (011) stay; the flight starts after the burst.
- (Added by the user during the fix) The "+N" float, the star burst and the star flight stay fully visible while the done card
  slides down: they are not rendered inside the moving card but in a fixed-position layer (portal) at the card's position measured
  at the moment of Done (before the FLIP). The card's slide starts after a short delay (~300 ms) so the tap is still seen.

## Plan

1. `pages/myday/order.ts` (pure): `myDayOrder(tasks)` open first, then done by `doneAt`.
2. `useFlip` hook (small, in `pages/myday/`) for the list; star flight component `StarFlight.tsx` + a ref on the ScoreStrip total.
3. Size changes; CSS keyframes in `index.css` via tokens only.

## Tests first

- `client/src/pages/myday/order.test.ts`: "open tasks first in plan order, done tasks after by doneAt".
- `client/src/pages/MyDay.test.tsx`: "Done moves the card after the open ones"; "Undo moves it back";
  "special Done renders a flying star and the total updates after it lands" (fake timers / animation `finish`);
  "reduced motion: no flying star, total updates at once".

## Files likely touched

- `client/src/pages/MyDay.tsx`, `pages/myday/{TaskCard,ScoreStrip,StarFlight,useFlip,order}.ts(x)`, `client/src/styles/index.css`, tests

## Docs to update

`docs/behaviour.md` `/my-day` (display order, star flight); `ui` skill "Page files".

## Manual check

Phone as Anna: stars visibly bigger; Done on a special task → star flies to the total, total pops and counts up; Done on any task →
card slides to the bottom of the list; Undo → slides back up; reduced motion on → nothing flies or slides.

## Resolution

Fixed.

- `pages/myday/order.ts` `myDayOrder`: open tasks in plan order, then done ones by `doneAt` (newest last); MyDay renders
  this order (display only, the server order is untouched).
- `pages/myday/useFlip.ts`: FLIP on the card list via `offsetTop` inside the positioned list (scroll-proof), Web Animations
  API, 400 ms after a 300 ms delay (`fill: backwards` holds the old place); off with reduced motion or without `animate`.
- `pages/myday/StarFlight.tsx`: one fixed ⭐ (28 px) in a portal, arcing from the card's star to the ScoreStrip total
  (700 ms ease-out, shrink + spin) after a 600 ms wait for the burst; the top edge of the screen when the total is
  scrolled away; no `animate` → plain timer. MyDay keeps the flights; ScoreStrip shows `stars - inFlight` and pops the
  total (`animate-star-pop`, 1 → 1.25 → 1) on each landing. Undo drops that task's flights (count down at once).
  Several taps = several stars. Reduced motion: no flight, count at once.
- TaskCard: the "+N" float and star burst now render in a fixed `data-cheer-layer` portal at the card's rect taken at
  Done, so they stay put while the card slides. Card star 28 px (`h-7`), total star 24 px (`h-6`) + `text-lg` count.
- Tests: `order.test.ts` (1), `MyDay.test.tsx` "Done moves the card after the open ones", "Undo moves it back",
  "special Done renders a flying star and the total updates after it lands" (fake `Element.animate`, `finish()`),
  "reduced motion: no flying star, total updates at once", "float and burst play in the overlay layer, not inside the
  sliding card"; the +points float test now looks in the whole document. All new ones failed first (the reduced-motion
  one passed already, as before the change the count was immediate).
- Differs from the plan: the flight waits 600 ms (the burst is 700 ms, mostly faded by then) rather than the full burst.
