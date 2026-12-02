# 033 — My day: a rounder glow behind the points number

| Type   | Severity | Area | Size | Status | Depends on | Reported                      |
| ------ | -------- | ---- | ---- | ------ | ---------- | ----------------------------- |
| change | P2       | ui   | S    | fixed  | 032        | user 2026-12-02 (manual test) |

**Kickoff:** `Fix issue 033 (docs/issues/033-round-points-glow.md) using the fix-issue skill.`

## Problem / request

Manual test, phone, My day. The user: "make the shining background more round shaped on the score number."
032's glow (`@utility points-glow`) has no border radius, so the background and its 4px ring are a sharp-cornered box around the digits.

## Evidence

- `client/src/styles/index.css:410` `@utility points-glow { background-color: var(--primary-soft); box-shadow: 0 0 0 4px var(--primary-soft), 0 0 14px 4px var(--primary); }`
- `client/src/pages/myday/ScoreStrip.tsx:54` the `points-number` span (relative, scales 1.3× origin-left while rising, `points-glow` + `z-10`).

## Expected

- The glow is a soft **pill/oval**: `border-radius: 9999px` on the glowing state, so the background, the ring and the blurred glow follow a
  round shape. For 1–2 digits it should look close to a circle (e.g. a `min-width` equal to the line height while glowing, centred digits);
  for 3–4 digits a pill.
- Slightly larger, softer glow so the round edge reads (e.g. ring 6px, blur ~18px); still hides the word under it (032).
- No layout shift: only background/box-shadow/border-radius/transform change; neighbours never move (031/032).
- Light and dark both readable; tokens only.

## Plan

1. `index.css` `points-glow`: `border-radius: 9999px`, adjusted shadow. 2. If needed, ScoreStrip keeps a rounded class on the number span
   always (radius doesn't shift layout) so the transition looks round from the start.

## Tests first

- `client/src/pages/myday/ScoreStrip.test.tsx`: "while rising the number span is rounded-full" (class check), keep 032's test.

## Files likely touched

- `client/src/styles/index.css`, `client/src/pages/myday/ScoreStrip.tsx`, `ScoreStrip.test.tsx`

## Docs to update

None.

## Manual check

Phone, light and dark, as Maria: tap Done: the glow behind the growing number is round (a pill / circle), not a box; nothing moves.

## Resolution

`points-glow` now has `border-radius: 9999px`, ring 6px, blur 18px/spread 6px; the number span always has `rounded-full` (radius never shifts layout), idle transparent shadow matches the new sizes. Test: ScoreStrip.test.tsx asserts `rounded-full` while rising and after settling (failed first). Digits keep the existing `min-width: Nch`; no extra padding, to avoid layout shift.
