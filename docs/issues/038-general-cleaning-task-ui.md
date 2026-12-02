# 038 — General cleaning task on the board and My day: room picker, blocked Done, notes window

| Type    | Severity | Area | Size | Status | Depends on | Reported        |
| ------- | -------- | ---- | ---- | ------ | ---------- | --------------- |
| feature | P1       | ui   | M    | fixed  | 037        | user 2026-12-02 |

**Kickoff:** `Fix issue 038 (docs/issues/038-general-cleaning-task-ui.md) using the fix-issue skill.`

Part 3 of 3 (036 → 037 → 038). Decisions and API: see 037.

## Expected

**Admin board (Plan tab):**

- The built-in "General cleaning" task sits first in the library (translated title while unrenamed; a broom icon); no Delete in its menu; the
  "One per card" toggle shown on and locked. "+" / drag add one separate card.
- A cleaning card in Day or a member panel shows a **room field**: "Room: —" (warning tint, "Choose a room") or "Room 305". Clicking opens a picker:
  the search-by-number list of the General cleaning page's rooms (level order, number + type, the broom days-since colour as a hint), rooms already
  on another cleaning card that day greyed out with "on another card"; choosing sends `PATCH … { roomId }` (optimistic via `StockContext`, toast +
  reload on 409/failure); "Clear room" sets null. A done card's room is read-only.
- The card's title reads "General cleaning · 305" once a room is set, so the admin sees rooms at a glance.
- **Days since the last cleaning** (user 2026-12-02: "when the room number is entered, the card shows the number of days since it was last cleaned"):
  next to the room, the General cleaning page's broom badge: days since the room's latest general cleaning (`0` today, "—" never), coloured
  green/yellow/red by the same thresholds and helper as `/cleaning` (reuse its tile/`cleaningText` logic, from the real today). On a done card it
  shows the days **before** this task's cleaning (otherwise it would always read 0). Same on My day (from `/me/day` `room.lastCleaned`).

**My day (phone):**

- The card shows "Room 305" (big) under the title, with the days-since broom badge as on the board. Without a room: "Room not chosen yet" and Done disabled (with that text as its reason).
- Done: as other tasks (float, points, level), then a **notes window** opens (dialog, phone friendly): "Room 305 cleaned ✓", the room's notes
  (date · who · text, newest first, scroll box), a note field (≤ 500, counter) with "Save note" (`POST /me/tasks/:id/note`; toast "Note saved",
  the note appears on top, field clears) and "Close". Closing without a note is fine. Reduced motion: no special handling beyond the dialog.
- Undo: as other tasks; the room's cleaning is removed by the server (no extra dialog).
- A removed room: "Room removed — ask the admin", Done disabled.

**General cleaning page:** nothing new; the room shows cleaned today by the member after Done (already from the shared data on the next refresh).

Texts in en/et/ru (`i18n` skill). Tokens only.

## Tests first

- `client/src/pages/team/Board.test.tsx`: "a cleaning card shows Choose a room; picking 305 sends PATCH roomId and the card shows 305";
  "a room on another card that day is disabled in the picker"; "a card with room 305 shows 12 days (yellow) since its last cleaning"; "the built-in task has no Delete".
- `client/src/pages/MyDay.test.tsx`: "cleaning card without a room: Done disabled with Room not chosen yet"; "the card shows the days since the room's last cleaning"; "Done on a cleaning card opens the
  notes window with the room's notes; Save note POSTs and shows it; Close closes"; "Undo sends done:false (no dialog)".

## Files likely touched

`client/src/pages/team/{Library,TaskCard,TaskGroupCard,MemberPanel,DayColumn,RoomPicker(new)}.tsx`, `client/src/context/StockContext.tsx`
(`setDayTaskRoom`), `client/src/pages/MyDay.tsx`, `client/src/pages/myday/{TaskCard,RoomNotesDialog(new),useMyDay}.ts(x)`, `i18n/*`, tests

## Docs to update

`docs/behaviour.md` Team Plan tab + `/my-day`, `docs/structure.md` (new files), `ui` skill "Page files".

## Manual check

Desktop: add General cleaning to Day twice, give them rooms 305 and 210 (305 greyed on the second card), drag 305 to Maria. Phone as Maria: card "Room 305",
Done → window with 305's notes, add "Window handle loose", Save, Close. General cleaning page: 305 shows 0 days, the note is in its notes. Undo on My day →
305 back to its old days-since. A card without a room: Done disabled.

## Resolution

Fixed.

- **Board:** the built-in shows translated (`lib/taskTitle.ts` `withTaskTitles` in `StockContext`'s shown data), 🧹, no Delete; `TemplateDialog` "One per card" on + locked. A cleaning `TaskCard` has a room field + new `team/RoomPicker.tsx` → `setDayTaskRoom` (`PATCH { roomId }`, optimistic); title "General cleaning · 305"; days-since via new `cleaning/DaysSince.tsx` + `roomView.ts` `taskCleaningDays` (done card: the cleaning before it, counted to the task's day).
- **My day:** `TaskCard` shows "Room 305" + badge, blocked Done with the reason; new `myday/RoomNotesDialog.tsx` after Done; `useMyDay().addNote` → `POST /me/tasks/:id/note`.
- **Tests:** 4 in `Board.test.tsx`, 4 in `MyDay.test.tsx` (7 seen failing first; "Undo sends done:false" already passed, kept as a guard).
- **Differs:** the board's done tick on a roomless card isn't disabled (the server's 409 → toast + reload); My day doesn't show the room type.
