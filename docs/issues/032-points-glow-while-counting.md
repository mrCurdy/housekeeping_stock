# 032 — My day: the growing points number glows over the word

| Type   | Severity | Area | Size | Status | Depends on | Reported                      |
| ------ | -------- | ---- | ---- | ------ | ---------- | ----------------------------- |
| change | P2       | ui   | S    | fixed  | 031        | user 2026-12-02 (manual test) |

**Kickoff:** `Fix issue 032 (docs/issues/032-points-glow-while-counting.md) using the fix-issue skill.`

## Problem / request

Manual test, phone, My day. The user: "When the number gets bigger to change, it covers the word points. Make the number glow so the
glowing background covers the word."
While counting (023) the points number scales to ~1.3× from its left edge and its glyphs overlap the word next to it (text over text).
The user accepts the overlap but wants it to look intended: a glowing background behind the number that hides the word while it's big.

## Evidence

- `client/src/pages/myday/ScoreStrip.tsx` (after 031: separate number span with a fixed width + word span; the number scales during
  `useCountUp`, `origin-left`, primary colour while rising), `client/src/pages/myday/motionTiming.ts` (`COUNT_UP_MS`),
  `client/src/styles/index.css` (tokens `--primary`, `--primary-soft`, animations).

## Expected

- While the number is counting up (the "rising" state), the number span gets a **glow pill**: rounded background in a soft primary tone
  (`bg-primary-soft`-like token, opaque enough to hide the word under it), a blurred glow around it (`box-shadow` in the primary colour,
  e.g. 0 0 12px), small horizontal padding, and it sits **above** the word (`relative z-10`), so where the scaled number overlaps the word,
  the glow covers the word cleanly instead of text over text.
- The glow fades in with the scale-up and fades out as the number settles back (same timing as the scale, constants in `motionTiming.ts`).
- No layout shift (031's rule): padding and shadow come with transform/`box-shadow` only, or the padding is always present and only the
  background/shadow fade; neighbours never move.
- Light and dark themes both readable (tokens only, no raw colours). Undo (counting down) has no glow, as it has no scale.
- Reduced motion: no scale, no glow.

## Plan

1. `ScoreStrip`: classes for the rising state on the number span; transitions on background-color/box-shadow/transform.
2. Optional `@utility points-glow` in `index.css` if the class list gets long.

## Tests first

- `client/src/pages/myday/ScoreStrip.test.tsx` (from 031) or `MyDay.test.tsx`: "while rising the number has the glow class and sits above
  the word (z-index class); after settling it doesn't"; "counting down has no glow"; "reduced motion: no glow".

## Files likely touched

- `client/src/pages/myday/ScoreStrip.tsx`, `client/src/pages/myday/motionTiming.ts`, maybe `client/src/styles/index.css`, tests

## Docs to update

None beyond the issue (or one line in `docs/behaviour.md` `/my-day` animations).

## Manual check

Phone (ru and en, light and dark) as Maria: tap Done: the number grows inside a soft glowing pill that hides the word while it's big, then the
glow fades and the word is back; nothing next to it moves.

## Resolution

ScoreStrip's number span is now `relative`; while rising it gets `z-10 points-glow` (new `@utility` in `index.css`: `--primary-soft` background, a 4px soft ring plus a 14px primary blur as `box-shadow`), otherwise a transparent background and transparent shadow, so background/shadow fade with the scale (transition 300 ms, same as the scale; no padding, so nothing moves). Counting down and reduced motion never set "rising", so no glow. Test added in `ScoreStrip.test.tsx` (failed first: no `points-glow`). `docs/behaviour.md` /my-day line updated. No new constants in `motionTiming.ts`: the 300 ms transition stays inline as for the scale.
