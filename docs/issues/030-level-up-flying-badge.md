# 030 — Level-up: a small flying badge from the tap instead of a full-screen card

| Type   | Severity | Area | Size | Status | Depends on | Reported                      |
| ------ | -------- | ---- | ---- | ------ | ---------- | ----------------------------- |
| change | P1       | ui   | S    | fixed  | 029        | user 2026-12-02 (manual test) |

**Kickoff:** `Fix issue 030 (docs/issues/030-level-up-flying-badge.md) using the fix-issue skill.`

## Problem / request

Manual test, phone, My day. The user: "new level animation: make it not take the whole screen. Make the message fly from the tap, get
bigger, then smaller and fly to the level status. Smoothly, so it doesn't take as much time as now, and not covering the content as a
window, only like a logo with a sign."
Today (023) a level-up opens `LevelUpOverlay`: a card over a dimmed full-screen backdrop, waits ~3 s (or a tap), then flies into the badge.

## Evidence

- `client/src/pages/myday/LevelUpOverlay.tsx` (backdrop, card, 3 s hold, tap/Escape), `useMyDay.ts` (`levelUp: { from, to }`),
  `MyDay.tsx`, `ScoreStrip.tsx` (the level badge = flight target, pulses twice on arrival),
  `motionTiming.ts` (all timings), `StarFlight.tsx` (021: fixed overlay layer, flight from the tapped card's rect with the Web Animations API),
  `components/ui/LevelBadge.tsx` (`size="lg"`), `client/src/lib/motion.ts` (reduced motion).

## Expected

- **No backdrop, no card, no blocking:** nothing dims or covers the page; taps go through (`pointer-events: none`), no focus trap, no
  Escape/tap needed.
- **The "logo with a sign":** the brush badge in the new level's colour (LevelBadge-like, icon + level name, e.g. 🖌 "Silver brush!"),
  rendered in the same fixed overlay layer as the star flight, starting at the **tapped Done button's position**.
- **Motion (one smooth sequence, ~1.6 s total):** appear at the tap at ~0.6× scale → grow to ~1.6× while rising slightly (~0.45 s,
  ease-out) → short hold (~0.25 s) → shrink to the badge's size while flying in an arc to the score card's level badge (~0.7 s,
  ease-in-out) → the real badge switches to the new level and pulses once. If the badge is scrolled out of view, fly to the top edge.
- Runs after the star flight starts (if any), not after it ends; several overlaps are fine.
- **Reduced motion:** no flight; the badge switches and shows a brief static highlight; an `aria-live` text "Level up: Silver brush" for
  screen readers in all cases.
- All durations/scales in `motionTiming.ts`. Remove `LevelUpOverlay` and its now-unused texts ("Tap to continue") if nothing else uses them.

## Plan

1. New `LevelFlight.tsx` (pattern of `StarFlight`), driven by `levelUp` + the tapped card's rect (pass it from the Done handler as the star does).
2. Replace the overlay in `MyDay.tsx`; keep the badge pulse in `ScoreStrip`.

## Tests first

- `client/src/pages/MyDay.test.tsx`: replace the overlay tests: "crossing 60 % renders a flying level badge (no dialog/backdrop) and the badge
  shows Silver after it lands" (fake `Element.animate` + `finish()`); "it doesn't block taps (pointer-events none, no role=dialog)";
  "reduced motion: no flight, badge switches at once, aria-live text present".

## Files likely touched

- `client/src/pages/myday/{LevelFlight,LevelUpOverlay,motionTiming,ScoreStrip}.tsx|ts`, `client/src/pages/MyDay.tsx`, `i18n/*`, tests

## Docs to update

`docs/behaviour.md` `/my-day` (level-up animation); `docs/structure.md`; `ui` skill "Page files".

## Manual check

Phone as Maria: tap Done until she crosses 60 %: a brush badge "Silver brush!" pops up from the button, grows, shrinks and flies into the level
badge in ~1.5 s; nothing darkens or covers the list; you can keep tapping meanwhile. Reduced motion: the badge just switches.

## Resolution

- New `client/src/pages/myday/LevelFlight.tsx` replaces `LevelUpOverlay.tsx` (deleted): a fixed, `pointer-events-none` portal
  (`data-level-flight`, no backdrop, no dialog, no focus) with the new level's `LevelBadge`; one WAAPI animation: appear at the tapped
  Done at 0.6×, grow to 1.6× rising 40 px (450 ms, ease-out), hold (250 ms), arc and shrink to 1× into the strip's badge (700 ms).
- `TaskCard` passes the tapped Done button's centre as `onDone`'s 3rd argument; `MyDay` stores it with the badge's position
  (`flightTarget`: top edge when scrolled away) at the tap, like the star flight. `ScoreStrip` gets `level` (keeps the old level until the
  flight lands) and `highlight` (reduced motion: a static ring for `LEVEL_HIGHLIGHT_MS`); the landing pulse now beats once.
- A sr-only `aria-live` line "Level up: Silver brush" (new `myDay.levelUpTo` in en/et/ru; `levelUp`/`tapToContinue` removed).
- `motionTiming.ts`: `LEVEL_UP_MS` gone, `LEVEL_GROW_MS`/`LEVEL_HOLD_MS`/`LEVEL_FLY_MS`/scales/rise/`LEVEL_HIGHLIGHT_MS`; the unused
  `level-in/out/ring` keyframes removed from `styles/index.css`.
- Tests (`MyDay.test.tsx`, replacing the overlay tests; the 3 new ones failed first): flying badge, Silver only after it lands + pulse;
  doesn't block taps (pointer-events-none, no dialog, another Done works meanwhile); reduced motion: no flight, switches at once,
  aria-live text. "Undo below the threshold" kept, now checks for no flight.
- Differences from the plan: the flying badge is the regular-size `LevelBadge` (scaled), without an added "!".
