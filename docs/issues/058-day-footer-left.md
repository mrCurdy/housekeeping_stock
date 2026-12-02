# 058 — Day column footer: "Left" instead of "Total"

| Type   | Severity | Area | Size | Status | Depends on | Reported        |
| ------ | -------- | ---- | ---- | ------ | ---------- | --------------- |
| change | P2       | i18n | S    | fixed  | –          | user 2026-12-03 |

**Kickoff:** `Fix issue 058 (docs/issues/058-day-footer-left.md) using the fix-issue skill.`

## Problem / request

> "instead of "Всего" put "Осталось""

Screenshot (desktop, light, Russian, Team → Plan, Day column footer): "Всего: 0 мин" above "Весь день: запланировано 11 ч 50 мин". The first line is the time still unassigned in Day, so "Left" says it better.

## Evidence

- `client/src/pages/team/DayColumn.tsx:109`: `tx.total(…)` = minutes of the unassigned Day tasks.
- `client/src/i18n/en.ts:624` `total: Total: …`, `et.ts:618` `Kokku: …`, `ru.ts:631` `Всего: …`.
- Tests: `client/src/pages/team/Board.test.tsx:118, 464, 469` (`'Total: …'`).

## Expected

- ru "Осталось: 0 мин", en "Left: 0 min", et "Jäänud: 0 min". "Whole day: … planned" unchanged.

## Plan

1. `i18n` skill: rename the key to `left` (or keep `total`, change the text; renaming is clearer) in en/et/ru; `DayColumn.tsx:109`; update the doc comment.
2. Update the three Board tests.

## Tests first

- `Board.test.tsx:118`: expect "Left: 30 min" (fails before the change).

## Files likely touched

- `client/src/i18n/{en,et,ru}.ts`, `client/src/pages/team/DayColumn.tsx`, `Board.test.tsx`

## Docs to update

`docs/behaviour.md` Day line if it says "column total".

## Manual check

Plan in ru/en/et: Day footer reads "Осталось / Left / Jäänud: …"; assigning a task lowers it.

## Resolution

Renamed the `total` key to `left` in en/et/ru (`Left:` / `Jäänud:` / `Осталось:`) and used it in `DayColumn.tsx`. Updated the Board tests that expected `Total: …` (4 lines) and the Day line in `docs/behaviour.md`. No new tests; the existing assertions were changed.
