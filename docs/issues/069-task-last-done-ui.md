# 069 — Library tasks: "Show when it was last done" (dialog and cards)

| Type    | Severity | Area      | Size | Status | Depends on | Reported        |
| ------- | -------- | --------- | ---- | ------ | ---------- | --------------- |
| feature | P2       | ui · i18n | M    | fixed  | 068        | user 2026-12-06 |

**Kickoff:** `Fix issue 069 (docs/issues/069-task-last-done-ui.md) using the fix-issue skill.`

## Problem / request

> "creating or editing a task i wanna see a toggle 'show when it was last time done' using the same principle as with general cleaning in rooms."

UI over #068 (decisions there): admin sees days + who on the Library card and the board cards.

## Evidence

- `client/src/pages/team/TemplateDialog.tsx` (Switches for special / "One per card").
- `client/src/pages/cleaning/DaysSince.tsx`: the broom badge (used by `team/TaskCard.tsx`, `RoomPicker.tsx`, `myday/TaskCard.tsx`).
- `client/src/pages/team/{Library,TaskCard,DayColumn}.tsx`: library card, board cards, grey assigned cards.

## Expected

- **Dialog:** Switch "Show when it was last done"; on → a number field "Should be done every N days" (1–365, default 7). Off = `everyDays` cleared. Works for the built-in General cleaning too.
- **Badge:** `DaysSince` gets an `icon` prop (default the broom; tracked tasks use lucide `History`). Days coloured by `lastDoneLevel`; label/tooltip "Done 5 days ago · Maria" / "Done today · Maria" / "Never done" (name from members, archived too; no name if unknown).
- Shown on the Library card, the Day column cards (pool and grey assigned) and member panel cards, for tracked tasks only. Uses the real today (not the date switcher's), like General cleaning. Not on My day.
- Updates by itself when a housekeeper marks Done (board polling); housekeepers see no change.
- en/et/ru text.

## Plan

1. `ui`: dialog fields → `editTemplate`/`addTemplate` send `everyDays` (null to clear); `DaysSince` `icon`; a small `LastDone` wrapper in `pages/team/` that reads `lastDone` + members; place it on the cards.
2. `i18n` keys under `team.library`.

## Tests first

- `client/src/pages/team/Library.test.tsx`: "the task dialog turns on last-done tracking with every N days"; "a tracked task's library card shows days since its last done copy and who".
- `client/src/pages/team/Board.test.tsx`: "a tracked task's Day card shows the last-done badge; untracked ones don't".

## Files likely touched

`pages/team/{TemplateDialog,Library,TaskCard,LastDone}.tsx`, `pages/cleaning/DaysSince.tsx`, tests, `i18n/{en,et,ru}.ts`.

## Docs to update

`docs/behaviour.md` (Library line), `docs/structure.md`, skill `ui` file list.

## Manual check

Team → Plan → ✎ a task → turn on "Show when it was last done", every 3 days → the library card shows "—" red. Plan it for a member, log in as that member, Done → the admin board shows 0 / green with the name after ≤ 15 s. A copy done 4 days ago (switch the date back, tick done) → yellow; 5+ → red. Turn off → badge gone.

## Resolution

`TemplateDialog` got a "Show when it was last done" Switch with an every-N-days field (default 7; off sends `everyDays: null`). New `team/LastDone.tsx` (`DaysSince` now takes an `icon`, History for tracked tasks) is on the Library card and `TaskCard` (Day pool, grey assigned, member panel). i18n en/et/ru under `team.library`.
Tests: Library.test (dialog on/off, card badge, untracked none), Board.test (Day card); all failed first.
Addition: a validation message `everyNeeded` for an out-of-range value.
