# 031 — My day: the points label keeps its width while counting

| Type | Severity | Area | Size | Status | Depends on | Reported                      |
| ---- | -------- | ---- | ---- | ------ | ---------- | ----------------------------- |
| bug  | P1       | ui   | S    | fixed  | –          | user 2026-12-02 (manual test) |

**Kickoff:** `Fix issue 031 (docs/issues/031-steady-points-label.md) using the fix-issue skill.`

## Problem / request

Manual test, phone, Russian. The user: "when the points number changes, the word очко / очков / очка changes its length, and other
elements move during the change. Make it still, keep the length the same."
While the month points count up (023, `COUNT_UP_MS` 1.2 s) every intermediate number re-renders `tx.points(n)`, so the Russian plural
flips between очко/очка/очков (and the number's digit count can change), and the stars and badge next to it jump sideways.
The same happens less visibly in et/en (point/points).

## Evidence

- `client/src/pages/myday/ScoreStrip.tsx:43` `useCountUp(month.points, COUNT_UP_MS)`, `:55` the scaling `inline-block … tabular-nums`
  element, `:59` `{tx.points(points)}` (number and word in one string), `:65` the stars next to it.
- `client/src/i18n/ru.ts:569` `points: (n) => p(n, { one: 'очко', few: 'очка', many: 'очков', other: 'очка' })` (en/et the same key).

## Expected

- Nothing next to the points moves while it counts, in all three languages.
- Split the number and the word: the number in its own `tabular-nums` span with a fixed width for the **target** value's digit count
  (e.g. `min-width: {digits}ch`, right-aligned), the word in its own span.
- The word doesn't flicker: during the count it shows the plural form of the **target** value (the final number), and it switches only if
  the final value needs another form; or it sits in a box as wide as the widest form (an inline-grid stacking all forms invisibly) — pick
  one, the result must be: no horizontal movement of the stars/badge during the count.
- The scale-up effect (023) stays, from the left edge (`origin-left`), on the number only, and must not push neighbours (transform only).
- Check the other counters that animate with words the same way (grep `useCountUp`); fix them the same way if they show a plural.

## Plan

1. i18n: add `pointsWord(n)` (word only) next to `points(n)` in en/et/ru (or reuse the plural helper); keep `points` for other uses.
2. `ScoreStrip`: number span + word span as above.

## Tests first

- `client/src/pages/myday/ScoreStrip.test.tsx` (new) or `MyDay.test.tsx`: "while counting from 340 to 375 (ru) the word stays 'очков' and
  the number span has a fixed min-width for 3 digits" (fake timers through the count).
- i18n test (if there is a plurals test file): `pointsWord` for 1, 2, 5, 21, 22, 25 in ru.

## Files likely touched

- `client/src/pages/myday/ScoreStrip.tsx`, `client/src/i18n/{en,et,ru}.ts`, tests

## Docs to update

`ui` skill only if it documents counters; otherwise none.

## Manual check

Phone in Russian as Maria: tap Done several times: the number counts, "очков" (or the right form for the end value) stays, the stars and
the brush badge don't move. Same in et/en.

## Resolution

`ScoreStrip` now renders the number in its own `tabular-nums` span with `min-width: {digits of the target}ch`, right-aligned, scaled from the left (transform only), and the word in a separate span from new `myDay.pointsWord(n)` (en/et/ru) of the **target** value, so the word never flickers. `useCountUp` is used only here. Tests: `client/src/pages/myday/ScoreStrip.test.tsx` (new, fake timers: 340 to 375 in ru keeps "очков" and 3ch; 9 to 11 shows "очков", 2ch) and a `pointsWord` ru test in `i18n.test.tsx`; the ScoreStrip tests failed first (no number/word spans). Docs: `ui` skill ScoreStrip line.
