# 047 — Board cards: drop the ×n badge (the stepper already shows the count)

| Type   | Severity | Area | Size | Status | Depends on | Reported        |
| ------ | -------- | ---- | ---- | ------ | ---------- | --------------- |
| change | P2       | ui   | S    | fixed  | –          | user 2026-12-02 |

**Kickoff:** `Fix issue 047 (docs/issues/047-no-copies-badge.md) using the fix-issue skill.`

## Problem / request

> "Here we have badge x2 and input 2. remove badge, it takes space and covers the title"

Screenshot (desktop, dark, admin, Team → Plan, Day column): card "Room ch..." truncated next to a
"×2" badge, with the "− [2] +" stepper below. The count is shown twice and the badge squeezes the title.

## Evidence

- `client/src/pages/team/TaskCard.tsx:134`: `{many && <Badge>{tx.times(copies.length)}</Badge>}` next to the title.
- Stepper: `TaskGroupCard.tsx` (Day and member modes), so every group card already shows the number.
- Tests asserting the badge: `Board.test.tsx:215, 331, 343, 351, 386, 392` (`getByText('×n')`).

## Expected

- No ×n badge on Day or member-tab group cards; the title gets the full width (truncates only if really long).
- The stepper input shows the count. The grey Day card "×3 · Maria" (`DayColumn.tsx:90`, no stepper) stays as is.
- Group behaviour (menu "all" actions, drag one copy) unchanged.

## Plan

1. `ui` skill: remove the badge in `TaskCard.tsx` (and `tx.times` if unused; drop the key in en/et/ru via `i18n` if nothing else uses it). Fix the doc comments that mention the ×n badge (`TaskCard.tsx:43`, `TaskGroupCard.tsx:24`, `MemberPanel.tsx:31`).
2. If the Library dialog text "Each copy is its own card; no ×n." no longer makes sense, reword it in all three languages (e.g. "Each copy is its own card, no quantity").
3. Rewrite the Board tests to read the count from the stepper input instead of the badge.

## Tests first

- `client/src/pages/team/Board.test.tsx`: "ten copies show as one card ×10" → asserts the stepper value is 10 and no "×10" text in the card.

## Files likely touched

- `client/src/pages/team/TaskCard.tsx`, `Board.test.tsx`, maybe `i18n/{en,et,ru}.ts`, `TaskGroupCard.tsx`, `MemberPanel.tsx` (comments)

## Docs to update

`docs/behaviour.md` Team section if it mentions the ×n badge.

## Manual check

Desktop Team → Plan: a Day card with 2+ copies shows only the title (full width) and "− [n] +"; same on a member tab. Layout: stepper on the minutes/points row, title line-clamp-2 (test asserts the class).
Grey "×3 · Maria" cards unchanged.

## Decision:

User follow-up: the title must use the free space. Only ⋮ stays right of the title; the stepper moves to the bottom row with minutes/points, right-aligned (wraps below when narrow); title is `line-clamp-2` instead of `truncate`.

## Resolution

Removed the ×n Badge from `TaskCard` (and the unused `times` i18n key in en/et/ru); fixed comments.
Reworded Library hint to "Each copy is its own card, no quantity." in all three languages.
Board tests now read the count from the stepper input; the ten-copies test also asserts no "×10" text (failed first).
Layout: stepper on the minutes/points row, title line-clamp-2 (test asserts the class).
Grey "×3 · Maria" cards untouched.
