# 009 — Schedule tab: monthly hours per member

| Type    | Severity | Area | Size | Status | Depends on | Reported        |
| ------- | -------- | ---- | ---- | ------ | ---------- | --------------- |
| feature | P1       | ui   | M    | open   | 006        | user 2026-12-02 |

**Kickoff:** `Fix issue 009 (docs/issues/009-schedule-tab.md) using the fix-issue skill.`

## Problem / request

Stage "Team". Shared decisions for the whole stage: `docs/issues/001-team-rules-and-types.md` → "Stage decisions"; read that section first. UI rules: `ui` + `i18n` skills (all text en/et/ru, semantic colour tokens, no new libraries). The admin sets a monthly schedule: which day each member works and how many hours (usually 8, can differ).
The Plan board then shows only that day's active members with their hours.

## Evidence

- `PUT /team/schedule/:memberId/:date` (004); `TeamData.schedule` (001); Schedule tab frame (006).

## Expected

- Month switcher (‹ month ›, starts at the selected day's month).
- Grid: rows = non-archived members, columns = days 1…n with weekday letter (weekends tinted, today outlined).
- Empty cell = off. Click/Enter on empty → 8 h. Click a filled cell → small editor (number, step 0.25, 0 or clear = off).
  Optional: "Fill Mon–Fri with 8 h" per member row (confirm).
- Row total hours for the month; per-day count of people working in the footer.
- Desktop; the grid scrolls horizontally inside its card, the name column stays fixed.
- `teamMutations.setHours(memberId, date, hours)`.

## Plan

1. `pages/team/Schedule.tsx` (+ `ScheduleCell.tsx`), mutation, texts.

## Tests first

- `client/src/pages/team/Schedule.test.tsx`: "click empty cell sets 8 and sends PUT"; "editing to 6 sends 6, clearing sends 0";
  "row total sums the month"; "archived members are not listed"; "month switch shows the other month".

## Files likely touched

- `client/src/pages/team/Schedule*.tsx`, `context/stock/mutations.ts`, `i18n/*`

## Docs to update

`ui` skill "Page files"; `docs/structure.md`; `docs/behaviour.md` `/team` Schedule tab.

## Manual check

Desktop: give Anna 8 h Mon–Fri this month, Maria 6 h on a few days; check totals; back to Plan → only the
scheduled ones appear for each day.

## Resolution

_(filled by the fixer)_
