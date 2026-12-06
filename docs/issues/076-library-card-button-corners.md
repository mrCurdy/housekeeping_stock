# 076 — Library card: ✎ in the top-right corner, + in the bottom-right corner

| Type   | Severity | Area | Size | Status | Depends on | Reported        |
| ------ | -------- | ---- | ---- | ------ | ---------- | --------------- |
| change | P2       | ui   | S    | fixed  | 074        | user 2026-12-06 |

**Kickoff:** `Fix issue 076 (docs/issues/076-library-card-button-corners.md) using the fix-issue skill.`

## Problem / request

> "make edit btn on the right top corner, + btn on the right bottom corner"

Screenshot (Dispatcher → Plan → Library, ru, dark): "Лестница" / "30 min 30 pts" with + ✎ together on the meta row (after #072/#074).

## Decision (dispatcher)

- Row 1: title (flex-1, still wraps) + ✎ (ghost, icon-sm) at the right, top-aligned.
- + (outline, icon-sm) sits at the right of the card's **last** row: the meta row when there's no
  description, else the description row (description truncates beside it). Never its own extra row.
- Same buttons, labels, handlers; drag of the card unchanged; General cleaning gets the same layout.

## Evidence

- `client/src/pages/team/Library.tsx`: card markup (title row, meta row with the button group, description row) from #072/#074.
- `client/src/pages/team/Library.test.tsx`: #072's test "buttons in the minutes/points row" now changes.

## Tests first

- `client/src/pages/team/Library.test.tsx`:
  - "the edit button shares the title's row" (✎ and the title have the same parent)
  - "the add button is on the card's last row: the meta row without a description, the description row with one"
- Replace #072's "buttons in the minutes/points row" test.

## Files likely touched

`client/src/pages/team/Library.tsx`, `Library.test.tsx`.

## Docs to update

`docs/behaviour.md` Plan → Library line, if it describes the button placement; else none.

## Manual check

Plan → Library (phone and desktop): ✎ top right, + bottom right, with and without a description; long titles wrap left of ✎.

## Resolution

Library card: title row = title + ✎ (top right); + sits at the right of the last row (meta row, or the description row, where the description truncates beside it) via a local `addButton`.
Tests: replaced #072's button-row test with "edit shares the title's row" and "add on the last row"; failed first, pass now.
Docs: behaviour.md names no placement, unchanged.
