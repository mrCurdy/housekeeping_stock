# 061 — The client's "today" is fixed when the page loads

| Type | Severity | Area | Size | Status | Depends on | Reported        |
| ---- | -------- | ---- | ---- | ------ | ---------- | --------------- |
| bug  | P1       | ui   | S    | fixed  | –          | user 2026-12-03 |

**Kickoff:** `Fix issue 061 (docs/issues/061-client-today-frozen.md) using the fix-issue skill.`

## Problem / request

Found while looking into 060 ("still see the 2 of December instead of todays 3"). A tab or phone left
open overnight keeps yesterday as "today": the selected day, the Today button and the min/max range
all stay on the day the page loaded, until a reload.

## Evidence

- `client/src/context/DateContext.tsx:27`: `bounds` (today, minDate, maxDate) is computed once in `useState`
- `client/src/context/DateContext.tsx:35`: the selected date starts at that frozen today

## Expected

- When the local day changes (check on window focus / `visibilitychange` and a once-a-minute timer), `today`, `minDate` and `maxDate` move on.
- If the selected date was the old today, it follows to the new today. A day the user picked on purpose stays (if it's still in range; otherwise it clamps).

## Plan

1. `DateContext.tsx` (skill `ui`): keep `today` in state, refreshed by focus/visibility + a 60 s interval; derive bounds from it; when today changes and `date === oldToday`, set `date` to the new today; clamp `date` into the new range.
2. Docs: `docs/behaviour.md` note on the selected day rolling over.

## Tests first

- `client/src/context/DateContext.test.tsx` (new, fake timers): "today rolls over at midnight and the selected today follows"; "a picked past day stays after midnight".

## Files likely touched

- `client/src/context/DateContext.tsx`, new `client/src/context/DateContext.test.tsx`, `docs/behaviour.md`, `docs/structure.md` (new test file, if test files are listed)

## Docs to update

`docs/behaviour.md` (selected day) · `docs/structure.md` if it lists test files

## Manual check

Open Stock in the evening and leave the tab open; after midnight switch back to it: the date shows the new day without a reload.

## Resolution

`DateProvider` keeps `today` in state; a 60 s interval plus window focus / visibilitychange re-read the local day. min/max derive from it. If the selected day was the old today it follows; a picked day stays, clamped into the new range.
Tests: `client/src/context/DateContext.test.tsx` (rollover with fake timers; picked past day stays), failed first.
Docs: `docs/behaviour.md` line under Stock. No new files to list in structure.md.
