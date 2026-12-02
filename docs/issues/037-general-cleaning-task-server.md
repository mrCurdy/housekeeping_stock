# 037 — Built-in "General cleaning" task: a room per card, Done records the room's cleaning (shared · db · server)

| Type    | Severity | Area                 | Size | Status | Depends on | Reported        |
| ------- | -------- | -------------------- | ---- | ------ | ---------- | --------------- |
| feature | P1       | shared · db · server | M    | fixed  | 036        | user 2026-12-02 |

**Kickoff:** `Fix issue 037 (docs/issues/037-general-cleaning-task-server.md) using the fix-issue skill.`

Part 2 of 3 (036 → 037 → 038). No UI here except what tests need; 038 builds the screens.

## Problem / request

The user: "add one default task that connects with the General cleaning page. When it's in the daily schedule or under an employee, the admin enters
the room number for it, from the existing rooms in General cleaning. They can't be copies, only unique cards. When the employee marks it done, update
the room and pop up the window with notes for this room's cleaning."

User decisions (2026-12-02):

- No room chosen → the employee's **Done is blocked** (card says "Room not chosen yet").
- After Done: a window with the room's **notes + a field to add one** to this cleaning (038).
- **Undo removes the cleaning** the task recorded; a note written stays.
- **A room can be on only one General cleaning card per day.**
  Dispatcher's choices: one built-in task, always in the library (title/description/minutes/points editable, **can't be deleted**), `single`
  (036) always on; the room is set by the admin only.

## Evidence

- Tables: `team_templates`, `team_day_tasks` (migration 11), `cleanings (room_id, date, by, at)` (no id; migration 5), `room_notes` (migration 10).
- Rooms/cleanings repo: `server/src/db/sqlite/rooms.ts`; team repo `server/src/db/sqlite/team.ts`; routes `server/src/routes/{team,me,rooms}.ts`.
- Cleaning rules: `docs/behaviour.md` `/cleaning` (an earlier day goes behind later cleanings; `pruneCleanings`).

## Expected

**Data (migration 16, after 036's 15):**

- `team_templates.kind TEXT` (NULL = ordinary; `'cleaning'` = the built-in) — the migration inserts the one built-in template (fixed id, e.g.
  `tpl-general-cleaning`, title '' = shown translated as the app's "General cleaning" until the admin renames it, 60 min, points by `suggestPoints`,
  `single` on, pos 0). Fresh DBs, seeds and a restore of an old backup without it get it too (`normalizeTeam`/fill ensures exactly one).
- `team_day_tasks.kind` (copied) and `team_day_tasks.room_id TEXT` (nullable; no FK — the room may be deleted later: then it reads as "room removed").
- Shared types: `TaskTemplate.kind?: 'cleaning'`, `TeamDayTask.kind?`, `TeamDayTask.roomId?`; zod.

**Rules / routes:**

- Template: `DELETE` of the built-in → 409 (new or reused sentinel, via `HttpError`), its `kind`/`single` can't be changed by `PATCH`.
- `PATCH /team/days/:date/tasks/:id { roomId: string | null }` (`allow('team')`): only on a `kind: 'cleaning'` task; room must exist (404 via `found`);
  a room already on another cleaning task that date → 409 `'duplicate'`; null clears it. Changing the room of a done task → 409.
- Done (`PUT /me/tasks/:id/done {done:true}` and the admin's board tick): a cleaning task without a room (or with a removed room) → 409 (sentinel,
  client shows "Room not chosen yet"). With a room: in the **same transaction** set `done_at` and insert a cleaning `{ room_id, date: task date,
by: member's name (admin tick of an unassigned task: 'Admin'… use the assigned member's name if any), at: done_at }`.
- Undo (`done:false`): delete the cleaning matching `room_id + date + at = old done_at` in the same transaction (only that one; other cleanings stay).
- `GET /me/day` includes for each cleaning task `room: { id, number, type?, lastCleaned?: { date, by } } | undefined` (the room's latest general cleaning **before** this task's own one, so a done card still shows how long it had been) and the room's notes (newest first, last 20) so My day can
  show them; `POST /me/tasks/:id/note { text }` (member's own done cleaning task, today only, ≤ ROOM_NOTE_MAX) adds a room note dated the task's day
  with the member's name (the same `room_notes` the General cleaning page shows) → returns the note.
- `/data` (admin) carries `roomId`/`kind` on day tasks; the cleaning shows on `/cleaning` like any other (days-since resets).

## Plan

shared types/zod/normalize + tests → migration 16 + repo methods (`setDayTaskRoom`, done/undo with cleaning, `addRoomNoteFromTask`) →
routes with guards (`auth` skill) → tests.

## Tests first

- `shared/src/team.test.ts`: "normalizeTeam ensures exactly one built-in cleaning template".
- `server/tests/team.cleaning.test.ts` (new):
  - "the built-in template exists on a fresh DB and can't be deleted (409)";
  - "admin sets a room on a cleaning task; unknown room 404; same room on another card that day 409; on an ordinary task 400";
  - "member Done without a room → 409";
  - "member Done with a room records a cleaning (date, member's name) and /data shows it; Undo removes exactly that cleaning";
  - "POST /me/tasks/:id/note stores a room note with the member's name; not own task → 403/404";
  - "GET /me/day returns room number, notes and lastCleaned (excluding the task's own cleaning) for a cleaning task";
  - "housekeeper without member / reception → 403 on the new routes".

## Files likely touched

`shared/src/team.ts`, `server/src/db/{types.ts,sqlite/migrations.ts,sqlite/team.ts,sqlite/rooms.ts,sqlite/rows.ts}`, `server/src/routes/{team,me}.ts`,
`server/src/seed/*`, tests

## Docs to update

`docs/behaviour.md` (data model: kind/roomId; Team rules; `/cleaning` gets cleanings from tasks), `docs/structure.md` (routes), `sqlite-db` and `auth` skills.

## Manual check

Covered by 038's screens.

## Resolution

Fixed.

- **Shared:** `TaskTemplate.kind?: 'cleaning'`, `TeamDayTask.kind?/roomId?`, `TaskKind`, `CLEANING_TEMPLATE_ID`
  (`tpl-general-cleaning`), `cleaningTemplate()`, `withCleaningTemplate` (exactly one built-in, forced `single`; later ones
  become ordinary; added first when missing), `TaskRoom`, `MyDayTask`; zod `kind`/`roomId` (lenient), `dayTaskRoomSchema`,
  `dayTaskPatchSchema` (room or move), `taskNoteSchema`. `normalizeTeam` keeps `kind`/`roomId` only on cleaning tasks.
- **DB:** migration 16 (`kind` on both team tables, `team_day_tasks.room_id`, the built-in inserted at pos 0, others shifted).
  `writeTeam` applies `withCleaningTemplate`; `isEmpty` and the seed's `hasData` ignore the built-in. `removeTemplate` →
  `'builtIn'`; `patchTemplate` keeps `single` on it; `setDone` of a cleaning task inserts/deletes its `cleanings` row (same
  transaction; by = assigned member's name, else 'Admin'; `at` = `done_at`; re-ticking a done task is a no-op) or returns
  `'noRoom'`; new `setDayTaskRoom`; `rooms.taskRoom(roomId, own?)`.
- **Routes:** `PATCH /team/days/:date/tasks/:id { roomId }` (400/404/409); template DELETE 409; done 409 "Room not chosen
  yet" (admin and member); `/me/day` tasks carry `room`; `POST /me/tasks/:id/note` → 201 note.
- **Tests:** `server/tests/team.cleaning.test.ts` (7) and `shared/src/team.test.ts` "normalizeTeam ensures exactly one
  built-in cleaning template", seen failing first. Existing team/sqlite/api tests now expect the built-in template.
- **Differs from the plan:** no separate `addRoomNoteFromTask` repo method (the route uses `rooms.addNote`); the note route
  answers 404 for another member's task (403 only for non-member sessions); a note before Done → 409, on an ordinary task → 400. Weak spot logged in `docs/behaviour.md`: `pruneCleanings` may drop the cleaning shown as `lastCleaned` once the
  task's own one exists (older than `HISTORY_DAYS`).
