# 050 — Card stepper: "+" stays at the right edge, the input next to it

| Type   | Severity | Area | Size | Status | Depends on | Reported        |
| ------ | -------- | ---- | ---- | ------ | ---------- | --------------- |
| change | P2       | ui   | S    | fixed  | 047        | user 2026-12-02 |

**Kickoff:** `Fix issue 050 (docs/issues/050-stepper-stays-right.md) using the fix-issue skill.`

## Problem / request

> "keep the + on the right as it was, and input next to it, do not make it jump to the left. Adjust card size if needed"

Screenshots (desktop, dark, Team → Plan, Day column, narrow column): with 2 copies the "− [2] +" stepper
wraps under "20 min 20 pts" and sits on the **left**; with 1 copy the lone "+" floats mid-card,
left of the ⋮ column. Before #047 the "+" was at the card's bottom-right corner.

## Evidence

- `client/src/pages/team/TaskCard.tsx:148`: `flex flex-wrap … justify-between` row (meta + `{children}` stepper) lives inside the left `min-w-0 flex-1` column, so its right edge stops before the ⋮ column (`:156`), and on wrap the stepper starts at the left.
- `TaskGroupCard.tsx:99`: the stepper (`−`, input, `+`).

## Expected

- The "+" is always at the card's bottom-right corner (right edge under the ⋮), the input and "−" to its left; this holds with 1 copy (only "+") and many.
- If the meta line and stepper don't fit on one row, the stepper goes to its own row, still right-aligned (card gets taller). Never left-aligned.
- Title width and ⋮ placement from #047 stay.

## Plan

1. `ui` skill: in `TaskCard.tsx` move the meta + stepper row out of the left column to a full-width row of the card (card becomes a column: [title | ⋮] row, then room/done lines, then the meta/stepper row), stepper wrapper `ml-auto` so a wrap keeps it right.

## Tests first

- `client/src/pages/team/Board.test.tsx`: "the stepper sits in a right-aligned wrapper at the card's bottom" (the stepper's wrapper has `ml-auto` and is not inside the title column). Cheap class check is enough; looks are for the manual check.

## Files likely touched

- `client/src/pages/team/TaskCard.tsx`, `TaskGroupCard.tsx` (maybe), `Board.test.tsx`

## Docs to update

none (unless `docs/behaviour.md` describes the card layout).

## Manual check

Desktop Plan, Day column and a member tab, also a narrow window and phone width: a single card's "+" is at the bottom-right corner under ⋮; with 2+ copies "− [n] +" ends at the same corner, wrapping to its own right-aligned row when tight.

## Resolution

`TaskCard` is now a column: [title/room/done lines | ⋮] row, then a full-width meta + stepper row; the stepper wrapper in `TaskGroupCard` has `ml-auto`, so "+" stays at the bottom-right corner and a wrap stays right-aligned.
Test: Board.test.tsx "the stepper sits in a right-aligned wrapper at the card's bottom" (failed first: no `ml-auto`).
behaviour.md Day line updated.
