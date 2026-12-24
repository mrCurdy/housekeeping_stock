# 085 — Room: button that clears a room's general cleaning history

| Type    | Severity | Area                    | Size | Status | Depends on | Reported        |
| ------- | -------- | ----------------------- | ---- | ------ | ---------- | --------------- |
| feature | P2       | server · db · ui · i18n | M    | fixed  | –          | user 2026-12-24 |

**Kickoff:** `Fix issue 085 (docs/issues/085-clear-room-cleaning-history.md) using the fix-issue skill.`

## Problem / request

The admin wants a button that clears one room's general cleaning history. It sits in the room's
cleaning dialog (`/cleaning`, tap a tile), under the history list. Admin only. Decided: per room
(not all rooms), admin only, with a confirm dialog. Room notes are kept.

## Evidence

- `client/src/pages/cleaning/CleaningDialog.tsx:122`: `<CleaningHistory roomId=…>` is the history list; the new button goes beside it.
- `client/src/pages/rooms/CleaningHistory.tsx:18`: shows `data.cleanings[roomId]`, first 10.
- `server/src/routes/rooms.ts:106`: `POST /rooms/:id/cleanings` is the pattern; new route uses `setup` + `found()`.
- `server/src/db/types.ts:142`: `RoomRepo` interface; `server/src/db/sqlite/rooms.ts:82` already deletes cleanings for a removed room.
- `client/src/context/stock/rooms.ts:37`: `removeRoom` is the optimistic-edit pattern (`edit` then `send`).
- `client/src/pages/cleaning/RoomNotes.tsx:58`: admin delete button + `useConfirm` pattern to copy.

## Expected

- Admin opens a room's dialog with history → "Clear history" button → confirm → the room's
  `cleanings` list is empty at once: history list hidden, latest cleaning reads "No general cleaning yet" (red tile).
- Room notes and the room card stay. Team "General cleaning" tasks that were already done stay done.
- `DELETE /api/rooms/:id/cleanings` → 204; unknown room → 404; housekeeper/reception → 403 (`setup` guard).
- Button hidden when there is no history; not shown to non-admins.
- Cancel in the confirm changes nothing.

## Plan

1. shared: nothing new (no schema, the route takes no body).
2. db: `RoomRepo.clearCleanings(roomId): Promise<boolean>` in `db/types.ts`; implement in `db/sqlite/rooms.ts`
   (`hasRow` check, then `DELETE FROM cleanings WHERE room_id = ?`, one `write()` transaction).
3. route: `r.delete('/rooms/:id/cleanings', setup, …)` in `server/src/routes/rooms.ts`, `found(…,'Room')`, 204.
4. client context: `clearCleanings(roomId)` in `client/src/context/stock/rooms.ts` (optimistic `edit('cleanings', delete key)`, then `api.delete`), exposed in `mutations.ts`/`StockContext`.
5. page: button in `CleaningDialog.tsx` below `CleaningHistory`, admin (`can('setup')`), `useConfirm` (title + "This deletes the history of Room N" text), `variant` destructive. Skill: `ui`.
6. i18n: button, confirm title/body, toast in en/et/ru (skill `i18n`).
7. docs: `docs/structure.md` (route in the `setup`/`cleaning` list), `docs/behaviour.md` "/cleaning General cleaning" section and the "Known weak spots" note on the done-task Undo.

## Tests first

- `server/tests/rooms.test.ts`: "clears a room's cleanings and keeps its notes" (204, then `GET /data` cleanings empty, notes still there).
- `server/tests/rooms.test.ts`: "unknown room → 404" and "housekeeper → 403" for `DELETE /api/rooms/:id/cleanings`.
- `server/tests/` db-level: "clearCleanings returns false for an unknown room" (if the repo tests are split that way).
- `client/src/pages/cleaning/CleaningDialog.test.tsx`: "admin sees Clear history after confirm; housekeeper does not see it"; "Cancel in the confirm sends nothing".

## Files likely touched

- `server/src/db/types.ts`, `server/src/db/sqlite/rooms.ts`, `server/src/routes/rooms.ts`
- `client/src/context/stock/rooms.ts`, `client/src/context/stock/mutations.ts`
- `client/src/pages/cleaning/CleaningDialog.tsx`
- `client/src/i18n/en.ts`, `et.ts`, `ru.ts`
- `server/tests/rooms.test.ts`, `client/src/pages/cleaning/CleaningDialog.test.tsx`

## Docs to update

`docs/structure.md` (room routes) · `docs/behaviour.md` ("/cleaning General cleaning" section, admin clear) · skills `ui`, `i18n`, `sqlite-db`.

## Manual check

Admin on /cleaning, phone and desktop: open a room with several cleanings → "Clear history" → confirm → history gone, tile red "—", Notes still listed. Housekeeper: no button. et/ru labels present.

## Resolution

Added `RoomRepo.clearCleanings`, `DELETE /api/rooms/:id/cleanings` (`setup`, 204/404), the optimistic `clearCleanings` mutation and an admin "Clear history" button (confirm, toast) in `CleaningDialog`; en/et/ru under `cleaning.history`.
Tests: two API tests in `server/tests/rooms.test.ts`; admin and housekeeper dialog tests in `client/src/pages/Cleaning.test.tsx` (the existing page test file, not a new `CleaningDialog.test.tsx`).
No separate repo-level test: the unknown-room case is covered by the API 404.
