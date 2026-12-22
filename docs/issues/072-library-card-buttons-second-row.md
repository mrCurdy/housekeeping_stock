# 072 — Library card: buttons on the second row, title gets the full width

| Type   | Severity | Area | Size | Status | Depends on | Reported        |
| ------ | -------- | ---- | ---- | ------ | ---------- | --------------- |
| change | P2       | ui   | S    | fixed  | 069        | user 2026-12-06 |

**Kickoff:** `Fix issue 072 (docs/issues/072-library-card-buttons-second-row.md) using the fix-issue skill.`

## Problem / request

> "move task card btns to the second row, to make more space for title"

Screenshot (Team → Plan → Library, ru, dark): "Утренний ресепшен" wraps to two lines because + ✎ 🗑 sit to its right;
below it "30 min 30 pts" and the description "Мусор, туалеты, к…".

## Decision (dispatcher)

- Row 1: the title alone, full card width (still wraps if very long).
- Row 2: "30 min · 30 pts" (and #069's last-done badge if it's there) on the left, the + ✎ 🗑 buttons on the right (General cleaning: + ✎ only, as now).
- Row 3: the description, as now.

## Evidence

- `client/src/pages/team/Library.tsx:~140-190`: title block and the button group side by side; minutes/points at `:154-155`.

## Expected

As the decision; same buttons, labels, handlers; drag of the card unchanged.

## Plan

`ui`: restructure the card's markup only (header row → title; meta row → `flex justify-between items-center` with the buttons).

## Tests first

- `client/src/pages/team/Library.test.tsx`: "a library card shows the buttons in the minutes/points row, not in the title row" (the buttons share a parent with the minutes text, not with the title).

## Files likely touched

`client/src/pages/team/Library.tsx`, `Library.test.tsx`.

## Docs to update

none (behaviour.md doesn't describe the card layout), unless it does.

## Manual check

Team → Plan, ru: "Утренний ресепшен" fits on one line; the buttons sit right of "30 min 30 pts"; + ✎ 🗑 still work; drag a card still works.

## Resolution

Library card markup: title row alone, then a meta row (min, pts, #069 last-done badge on the left; + ✎ 🗑 on the right), then the description. Card is no longer a flex row; buttons, labels, handlers and drag unchanged.
Test added in Library.test.tsx (failed first). No docs change needed.
