# 071 — Day column header: two tidy rows

| Type   | Severity | Area | Size | Status | Depends on | Reported        |
| ------ | -------- | ---- | ---- | ------ | ---------- | --------------- |
| change | P2       | ui   | S    | open   | –          | user 2026-12-06 |

**Kickoff:** `Fix issue 071 (docs/issues/071-day-header-two-rows.md) using the fix-issue skill.`

## Problem / request

> "In a Day header make only two rows, not three. First is a Title 'Day' then on the left 'Apply for tomorrow' and on second row 'Templates' on the left and 'Save as a template' on the right"

Screenshot (Team → Plan, ru, dark, desktop): "День" on the left, three right-aligned buttons wrapped into three rows
(Сохранить как шаблон / Шаблоны ▾ / Применить на завтра).

## Decision (dispatcher)

Row 1: title "Day" left, "Apply for tomorrow" right (next to the title, as the only other item on that row).
Row 2: "Templates ▾" left, "Save as template" right. Never more than two rows, also in ru/et and at phone width (labels may truncate, not wrap into a 3rd row).
Past day (no buttons): only the title row, as now.

## Evidence

- `client/src/pages/team/DayColumn.tsx:109-140`: one `CardHeader flex-row justify-between` with a `flex-wrap justify-end` group of the three buttons.

## Expected

As the decision; same buttons, handlers, disabled rules and labels.

## Plan

`ui`: `CardHeader` as a column of two `flex justify-between` rows; `min-w-0`/`truncate` on the button labels so a narrow column keeps two rows.

## Tests first

- `client/src/pages/team/Board.test.tsx`: "the Day header has the title and Apply for tomorrow in the first row, Templates and Save as template in the second" (rows via `data-row` attributes or DOM order within each row).

## Files likely touched

`client/src/pages/team/DayColumn.tsx`, `Board.test.tsx`.

## Docs to update

`docs/behaviour.md` (`/team` Day line: header layout) if it describes the buttons' place.

## Manual check

Team → Plan in ru and en, desktop and phone width: Day header is two rows (День · Применить на завтра / Шаблоны ▾ · Сохранить как шаблон); a past day shows just the title.

## Resolution

_(filled by the fixer)_
