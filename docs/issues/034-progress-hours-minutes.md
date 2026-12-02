# 034 — My day: the progress line shows hours and minutes

| Type   | Severity | Area      | Size | Status | Depends on | Reported                      |
| ------ | -------- | --------- | ---- | ------ | ---------- | ----------------------------- |
| change | P2       | ui · i18n | S    | fixed  | –          | user 2026-12-02 (manual test) |

**Kickoff:** `Fix issue 034 (docs/issues/034-progress-hours-minutes.md) using the fix-issue skill.`

## Problem / request

Manual test, phone, My day. The user: "On the progress bar we have only minutes, make hours and minutes."
The line under the bar reads e.g. "95 / 480 min · 20 %".

## Evidence

- `client/src/pages/myday/ProgressScale.tsx:55` `tx.progressText(doneMinutes, totalMinutes, percent)`.
- `client/src/i18n/en.ts:562`, `et.ts:564`, `ru.ts:577`: `progressText` builds `${done} / ${total} min · ${percent} %`.
- The same files already have `myDay.duration(minutes)` ("1 h 35 min", "8 h", "45 min", "0 min"), used by the 100 % line (`allDone`).

## Expected

- The progress line shows "1 h 35 min / 8 h · 20 %" (et/ru in their own units, from `duration`): `progressText` takes the two formatted
  durations as strings, and `ProgressScale` passes `tx.duration(doneMinutes)` and `tx.duration(totalMinutes)`.
- Under 60 min it stays "45 min"; whole hours "8 h"; 0 done → "0 min / 8 h · 0 %".
- The bar's `aria-valuetext` (if it uses minutes) uses the same durations.
- Check other My day places that show a raw minute total next to the bar (not per-task "35 min", which stays).

## Plan

1. i18n en/et/ru: `progressText: (done: string, total: string, percent: number)`. 2. `ProgressScale` passes durations.

## Tests first

- `client/src/pages/MyDay.test.tsx` (or a ProgressScale test): "progress line shows hours and minutes" (e.g. 95 of 480 → "1 h 35 min / 8 h · 20 %");
  ru: "1 ч 35 мин / 8 ч · 20 %" (use the real ru `duration` output). Update existing assertions that expect "… min ·".

## Files likely touched

- `client/src/pages/myday/ProgressScale.tsx`, `client/src/i18n/{en,et,ru}.ts`, tests

## Docs to update

None (or the /my-day line in `docs/behaviour.md` if it quotes the format).

## Manual check

Phone as Maria in en/et/ru: the line under the bar reads "1 h 35 min / 8 h · 20 %" style; after Done it updates.

## Resolution

`progressText` now takes two formatted duration strings; `ProgressScale` passes `tx.duration(done)` and `tx.duration(total)` (en/et/ru). The bar has no `aria-valuetext`; no other raw minute totals beside the bar. `docs/behaviour.md` example updated. Tests: new "progress line shows hours and minutes" (95 of 480), existing assertion updated; both failed first.
