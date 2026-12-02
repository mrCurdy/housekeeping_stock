# 023 — My day: bigger, slower points animation and a clearly visible brush level-up

| Type   | Severity | Area | Size | Status | Depends on | Reported                      |
| ------ | -------- | ---- | ---- | ------ | ---------- | ----------------------------- |
| change | P1       | ui   | S    | fixed  | 021        | user 2026-12-02 (manual test) |

**Kickoff:** `Fix issue 023 (docs/issues/023-bigger-slower-score-and-level-up.md) using the fix-issue skill.`

## Problem / request

Manual test on the phone, My day. The user: "make the brush status update also with animation that is clearly visible; the score
animation also make bigger, now it is too fast and tiny."
Today: the "+35" float is `text-lg` and runs `float-up 1100ms` (`styles/index.css:255`, `TaskCard.tsx:49`, unmounted after
`FLOAT_MS` 1300); the month points count up quickly in the score card; a level change shows only a text line
"Level up: Silver brush!" with `pop-in 400ms` for `LEVEL_UP_MS` 3000 (`MyDay.tsx:22`), and the brush badge itself just switches colour.

## Evidence

- `client/src/styles/index.css:252-320` animation tokens and keyframes (float-up, star-burst, shine, pop-in, glow).
- `client/src/pages/myday/TaskCard.tsx:9-49` (`FLOAT_MS`, the "+N" element), `ScoreStrip.tsx` (count-up of month points, `LevelBadge`),
  `client/src/components/ui/LevelBadge.tsx`, `client/src/lib/motion.ts` (count-up duration), `MyDay.tsx:22,43` (level-up timing).
- 021 (runs first) adds the star flight and the done-card slide; keep their timing consistent with this issue.

## Expected

- **Points float:** "+35" about 2× bigger (`text-3xl`, bold, primary, soft shadow so it reads on cards), rises further (~80 px), lasts
  ~1.8 s (hold near the top, then fade). `FLOAT_MS` follows the CSS duration.
- The float, star burst and star flight stay in the fixed overlay layer added by 021 (not inside the card), so they stay fully
  visible while the done card slides down (user 2026-12-02). Keep that when changing their size and timing.
- **Score count-up:** the month points count up over ~1.2 s (not instantly), with the number scaling up (1 → 1.3 → 1) and briefly taking the
  primary colour while counting. Undo counts down without the scale.
- **Brush level-up (clearly visible):** when a Done crosses a threshold:
  1. a full-width overlay card in the middle of the screen (over a dimmed backdrop, tap to dismiss) with a **large brush badge** (~96 px icon)
     in the new level's colour, the old badge turning into the new one (flip or cross-fade with a glow ring), the text "Level up!" and the level
     name ("Silver brush") big, plus a short sparkle;
  2. ~3 s later (or on tap) it shrinks and flies to the brush badge in the score card, which then pulses (glow, 2 beats).
     The existing text line can go. Also show it when the level goes **down** after an Undo? No — only up; going down just switches the badge.
- Everything goes through the motion helper: with `prefers-reduced-motion` no overlay movement (a static overlay with the new badge, dismissed
  on tap or after 3 s), no float, instant counts.
- Timings as named constants in one place (e.g. `pages/myday/motionTiming.ts`), so the user can ask for faster/slower later.

## Plan

1. Timing constants; keyframes in `index.css` (tokens only, light and dark).
2. `TaskCard` float size/duration; `ScoreStrip` count-up duration + scale; new `LevelUpOverlay.tsx` (portal, focus-safe, Escape/tap closes,
   `role="status"` text for screen readers); `LevelBadge` gets an optional `size="lg"`.
3. Texts in en/et/ru if new ("Level up!", "Tap to continue").

## Tests first

- `client/src/pages/MyDay.test.tsx`: "crossing 60 % shows the level-up overlay with the new level, tap closes it";
  "Undo below the threshold shows no overlay"; "reduced motion: overlay is static and closes after 3 s" (fake timers);
  "+points float is rendered with the large class".
- `client/src/components/ui/ui.test.tsx`: `LevelBadge size="lg"`.

## Files likely touched

- `client/src/styles/index.css`, `client/src/lib/motion.ts`, `client/src/pages/MyDay.tsx`,
  `pages/myday/{TaskCard,ScoreStrip,LevelUpOverlay,motionTiming}.ts(x)`, `components/ui/LevelBadge.tsx`, `i18n/*`, tests

## Docs to update

`docs/behaviour.md` `/my-day` (level-up overlay); `ui` skill ("Page files", LevelBadge size).

## Manual check

Phone as Maria (she's bronze at 47 %): tap Done until she crosses 60 % → a big overlay with the brush turning silver, then it flies into the
score card; "+N" is large and slow enough to read; the points count up visibly. Reduced motion → static overlay, closes on tap.

## Resolution

- **Timings** in `client/src/pages/myday/motionTiming.ts` (`FLOAT_MS` 1800, `BURST_MS` 900, `FLIGHT_MS`/`FLIGHT_DELAY_MS`
  moved there from `StarFlight`, `COUNT_UP_MS` 1200, `LEVEL_UP_MS` 3000, `LEVEL_FLY_MS` 600, `BADGE_PULSE_MS` 600). The float, burst
  and pulse durations are set inline (`animationDuration`) from these constants, so the TS file is the one place to change.
- **Float:** `text-3xl font-extrabold text-primary drop-shadow-md`, new `float-up` keyframes (pop in, rise to −80 px, hold, fade); it
  stays in 021's fixed `data-cheer-layer` portal; unmounted after `FLOAT_MS + 100`.
- **Count-up:** `ScoreStrip` counts over `COUNT_UP_MS`; while rising the number is `scale-[1.3] text-primary` (transition back to
  1 / `text-fg` when done); counting down has no scale. Note: the resting colour is now `text-fg` (was primary) so the primary flash shows.
- **Level-up:** new `LevelUpOverlay.tsx` (portal, dimmed `bg-bg/80` backdrop, "Level up!" + `LevelBadge size="lg"` in `role="status"`,
  the old level's brush flips out over it (`level-out`/`level-in`), glow ring (`level-ring`, currentColor = level colour), star sparkle;
  after 3 s / tap / Escape it flies (WAAPI) into the score strip's badge (`badgeRef`), which then pulses twice (`level-pulse`).
  Reduced motion: no animation classes, closes on tap/Escape/3 s, no flight. `useMyDay.levelUp` is now `{ from, to }`. The old text line
  is gone; `myDay.levelUp` is now plain "Level up!" plus `myDay.tapToContinue` (en/et/ru).
- `LevelBadge` gets `size="md" | "lg"` (`data-size`; lg = 96 px brush over the name).
- Tests: `MyDay.test.tsx` overlay shows the new level and tap closes it; Escape closes it; Undo below the threshold shows no overlay;
  reduced motion: static overlay closes after 3 s (fake timers); "+35" has `text-3xl`. `ui.test.tsx`: `LevelBadge size="lg"`. All
  failed first.
