# Behaviour

How the app works: data model, stock calculation, pages, team, weak spots. Read only the section a change touches (`grep -n '^##'`). Files: `docs/structure.md`.

## Data model

`StockData` is also the backup format; stored in SQLite tables (`sqlite-db` skill).

```
items:        [{ id, name, names?, multipliers: { [groupId]: qtyPerDeparture } }]
records:      { [itemId]: { [YYYY-MM-DD]: { c?, i?, m?, mc? } } }
groups:       [{ id, name }]
groupRecords: { [groupId]: { [YYYY-MM-DD]: { d } } }
locations:    [{ id, name }]                                   // rooms where stock is counted
counts:       { [YYYY-MM-DD]: { [locationId]: { [itemId]: number } } }   // missing = not counted
tasks:        [{ id, name, description, added?, removed?, earlier?: [{ name, description, until }], group? }]
taskGroups:   [{ id, name }]                                   // checklist cards, display order; never empty ('default', name '' = "Tasks")
checks:       { [YYYY-MM-DD]: { [taskId | taskId#lineKey]: ISO time ticked } }
notes:        { [YYYY-MM-DD]: string }                         // note for the next shift
stockCards:   ['departures' | 'items' | 'overview']            // Stock page card order; [] = default, missing follow
settings:     { saluteText?, cleanGreenDays?, cleanYellowDays?, rolePermissions?, teamLevels? } // missing = default, never stored equal to it
rooms:        [{ id, number, type?, note? }]                   // note ≤ ROOM_NOTE_MAX (500); shown by level (sortByLevel)
roomTypes:    [{ id, name, names? }]
roomUnits:    [{ id, name, names?, group }]                    // master layout every room shares
roomUnitGroups: [{ id, name, names? }]                         // [] only without units; 'units' (name '') = default group
roomStatuses: [{ id, name, color, names? }]                    // color ∈ ROOM_COLORS (10, green/yellow/red first); [] = DEFAULT_ROOM_STATUSES
unitStatus:   { [roomId]: { [unitId]: { status, by, at, note? } } }  // current only; missing = first status
cleanings:    { [roomId]: [{ date, by }] }                     // newest first
roomNotes:    { [roomId]: [{ id, date, by, text }] }           // newest first; never pruned
```

- **Record fields:** `d` departures of a group that day; `c` extra consumption (on top of auto, no UI now); `mc` manual consumption (replaces auto + extra); `i` income; `m` manual stock count (resets the running total that day).
- New IDs are UUIDs; old data has timestamp IDs. Both are plain strings.
- **Names in several languages** (items, room types, units, unit groups, statuses; not stock groups, count locations, task groups, room numbers, notes):
  - `name` is the base name; `names?: { en?, et?, ru? }` the per-language versions (`names.ts`); a language without a version shows the base (`displayName`). `normalizeStockData` drops blank versions.
  - Rename sends the UI language (`lang` in the `PATCH`) and changes only that version (`renameIn`); no `lang` = base name.
  - Create (`POST`) also sends `lang` and stores the base **and** that version (`createdName`); the client adds the same version to the new row. No `lang` (old clients) = base only.
  - Stored as a nullable `names` JSON column (migration 7).
  - Missing translations (admin only): a name without its own version in a language (`hasOwnName`) gets `nameMissing: true` from `localizeNames` (shown data, never stored), except the default unit group and default statuses, which the app translates itself. Shown as `text-untranslated` with a tooltip; Enter in its unchanged field (`CommitInput confirmUnchanged`) saves it as that language's version.
- **Room unit groups:** every unit has a `group` (missing or unknown = default group `units`, `unitGroupOf`). `unitGroupList` = stored groups + the default while a unit needs it; `normalizeStockData` stores it (migration 8 does the same for old DBs).
  - A group with units can't be deleted (`removeUnitGroupIn` → 'notEmpty', 409). One `pos` orders all units; groups have their own.
- **Pruning** (driver `prune`, on start and with every write, so also after Restore; a cheap date check makes it run about once a day, after that day's backup):
  - stock: records, departures and room counts before `keepFrom` = today − `HISTORY_DAYS` (30) − 2 are dropped; the day before it is written as one carried-over `m` per item (`pruneStock`). The Excel export starts at the oldest selectable day.
  - checklist ticks and notes older than `CHECKLIST_DAYS` (30) (`pruneChecklist`); cleanings older than `HISTORY_DAYS` except each room's latest (`pruneCleanings`).
- **Tasks change from a day onwards** (the day shown on `/checklist`); earlier days keep their list, wording and ticks.
  - On day D when `added ≤ D < removed`. `earlier` holds old wordings, each used before its `until`.
  - Removing a task the day it was added deletes it; otherwise it gets `removed` and loses only its ticks from that day on. `pruneTasks` forgets history older than 30 days.
  - Groups and a task's group aren't per day. No/unknown group = `default`, or the first group once that is deleted (`groupOf`). Tasks without `added` show on every past day.
- **Task instructions** are plain text with lists nested by 2 spaces: `- item`, `1. item`, `- [ ] item` (`noteText.ts`).
  - A checklist line is ticked per day under `checks[date]['<taskId>#<key>']`; the key hashes the line's text (plus occurrence), so rewording clears the tick.
  - Line ticks don't tick the task; the row shows "1/3".
- **Removing things:**
  - group: drops its departures and multipliers; item: drops its records and counts.
  - room (count location): its counts stay and still count (shown as "Removed rooms").
  - room unit: drops its statuses on every card; room status: its units reset to the first (the last can't be removed); room type: cleared on its cards; room card: drops its statuses, cleanings and notes (`rooms.ts`).

## Stock calculation

`dayFigures(item, date, prevTotal)` is the single source of the stock rules (`createStockMath`).

- **End-of-day total**, first match wins: `m` (typed on Stock); `roomSum()` (that day's room counts, removed rooms included); else `prevTotal + i - consumption`.
- **Consumption** = `mc` if set, else auto + `c`; auto = Σ groups `multipliers[g] × d`.
- A manual count `m` is the end-of-day figure: that day's income and consumption are ignored (confirmed by the user).
- Totals are never stored. `calculateTotal` replays from the latest count on or before the day (no count: from the earliest record). `series(item, toDate)` returns all days in one pass (Overview, Excel).
- Negative totals are shortages (`val-short`).

## Pages

### `/stock`

Three cards in `stockCards` order, then the legend.

- Departures and Stock share a row on wide screens (1fr / 2fr) while adjacent; Overview takes a full row.
- With `setup` (admin) each card header has a grip (drag onto another card, or ↑/↓); the order is global (`PUT /stock-cards/order`). Hidden cards keep their place.
- Departures per group (⚙ opens items-per-departure).
- Items: Consumption / Income / Total for the day; × clears a manual value. Needs `daily` (default admin only); without it fields are disabled with no ×. Totals from room counts are blue with "2/3 rooms".
- Overview (`OverviewCard`):
  - a column per navigable day up to tomorrow (further only up to the selected day or the last future day with an entry); sideways scroll with pinned item names (`scrollbar-thick`); the selected day is centred;
  - "—" on days without consumption, income or count;
  - an item's name opens one row per room with that day's count ("—" = not counted) and a "Removed rooms" row.

### `/counter`

- `/counter` shows all rooms (items × rooms + Sum); `/counter/:locationId` is one room's list (bookmarkable per floor). Rooms are managed under "Manage rooms".
- Typing makes a draft (`useCountDrafts`, kept in `Counter`, survives room switches). Save/Enter → `setCount`, then focus moves to the next item. Row states: empty / draft / saving / saved / error. Unsaved drafts trigger `beforeunload`.
- Saving a room's last uncounted item plays the fireworks (`Salute`); re-saving doesn't.

### `/checklist`

- Same tasks every day, ticked per day (each day starts empty), tick time shown. Tasks with a description open accordion-style.
- Below: "Notes for the next shift": the previous day's note read-only above this day's `CommitTextarea`.
- Group cards ("Before 11", "Service"…), each with its own progress; one `default` group at first. The empty checklist shows one card with the empty state; roles without `tasks` don't see empty groups.
- With `tasks`:
  - "Add group" below the cards; ✎ in a header renames or deletes the group (confirmed; its tasks move to the group above; the only group can't be deleted); the header grip drags the card (or ↑/↓);
  - "New task" per card; each row has a grip: drag (mouse/touch, page scrolls near edges) also onto another group's card, or ↑/↓ (past a card edge = next group). Order and group are global (`PUT /tasks/order`).
  - ✎ opens `TaskEditor` in place: name, instructions, ↑/↓, remove, all from that day on. Saves only on Save, never on blur.
- `NoteEditor` (instructions): buttons for bullets, numbers, checklists, indent/outdent; Enter continues a list, Enter on an empty item ends it, Tab/Shift+Tab indent.
- Ticking a group's last task (not on opening/polling a finished day) plays fireworks spelling `settings.saluteText` (default "Tubli!"). Checklist lines in instructions don't count.

### `/rooms` "Room statuses"

`setup` only (others redirect to `/cleaning`). One card per room, by level then number (`sortByLevel`), 1/2/3-column grid.

- Search (when rooms exist, not remembered): room numbers only, from the first digit (`3` → 301, 315, not 103), any case, numeric keypad on phones; ignores the level filter while typed; sort and hide-green still apply.
- Filter bar (remembered per device): "All" or one level (first characters of room numbers); sort toggle "Needs attention first" (red, yellow, extra colours, green; again = level order); "Hide all-green rooms" (unit statuses only). No match: "No rooms match" + Show all (clears search, level, hide-green; keeps sort).
- View toggle Full / Compact (remembered; phones start compact): compact = square tiles (number, type, wrench in the worst status colour). A tapped tile opens as a full card on its own row (`col-span-full`, `max-w-xl` from `sm`); one open at a time, × closes; not remembered, closes when filters hide it.
- Card: number, type, its note (saved on blur), each master unit (by group, small group headings when several) with its status tinted, note, who and when of the last change.
- Changing a status opens `WhoDialog` (name required, optional note); Cancel sends nothing. ✎ edits number and type or deletes the card (confirmed); a duplicate number shows an error.
- Rooms are added only in Settings. No units: a notice (admin: "Open Settings" link). No rooms: empty state pointing to Settings.

### `/cleaning` "General cleaning"

`cleaning` permission (admin, housekeeper incl. QR; not reception).

- Dense grid of square tiles (4 columns on phones up to 12), no Full/Compact. A tile: room number and a broom with the days since the latest cleaning (0 = today, from the real today, not the date switcher), green/yellow/red by the thresholds; never cleaned = red "—". Accessible name in words (`cleaningText`).
- Search as on `/rooms`; level buttons and "Dirty first" (most days first, never cleaned on top, ties by level), both remembered per device. No match: "No rooms match" + Show all (keeps Dirty first).
- A tile opens `CleaningDialog`: room, latest cleaning ("Cleaned 12 days ago · Anna" / "No general cleaning yet"), the last 10 cleanings, required "Your name" (prefilled from `localStorage['rooms.who']`), optional "Note" (≤ 500) with "Add note", and Cancel / Choose date / Cleaned today.
  - Cleaned today: `POST /rooms/:id/cleanings` (today, plus the note), then fireworks.
  - Choose date: date field (yesterday preset, `max` today), Back / Mark cleaned; fireworks only if today; an earlier day goes behind any later cleaning. Back keeps the note; Cancel/Back send nothing.
- Notes: saved with a cleaning (its day) or alone via "Add note" (`POST /rooms/:id/notes`, today, needs name + text, no fireworks, "Note saved" toast, dialog stays). "Notes" lists the room's notes newest first ("date · who", text). Kept forever, in backups, deleted with the room card. Admin (`setup`) has ✎ (edit in place; saving blank deletes) and 🗑 (confirmed); the housekeeper only reads.
- No rooms: admin gets "Open Settings", housekeeper "Ask the admin to set this up."

### `/my-day` "My day"

Member sessions only (personal PIN; NAV `needsMember`, first in NAV = their home; shared housekeeper PIN, QR and other roles have no entry and redirect). Phone first.

- Layout:
  - greeting by time of day (before 12 / 18 / after) and today's date;
  - score strip: month points and ⭐, today's `LevelBadge` (Bronze/Silver/Golden brush), "Today: 47 %", "next level at 85 %" (none at gold);
  - today's scale ("30 min / 1 h · 50 %"; all done: "All done · 6 h 20 min · 100 %");
  - the member's task cards (title, description, minutes, points, ⭐) with a big Done; done cards are tinted with ✓ and Undo. No tasks: "No tasks for you today yet".
- **Identical copies** (same template, title, minutes, points, ⭐; `groupMemberTasks` in `lib/taskGroups.ts`, done and open together) are **one card**: "35 min each · 35 points each", "1/12 done" with a segmented bar. Done ticks the next open copy (plan order), Undo the latest ticked; each is one request with its own float/star/level-up; "12/12 done ✓" = done. "One per card" tasks are never grouped.
- Order (`myDayGroups`, display only): open groups first in plan order, then done by `doneAt`. On Done/Undo the card slides to its new place after ~300 ms (`useFlip`).
- Data: Done/Undo shows at once (`dayProgress`), sends `PUT /me/tasks/:id/done`, the answer replaces the state; failure → toast + reload. Refreshed every 15 s and on focus (`useMyDay`, not `StockContext`).
- Game layer (all timings in `pages/myday/motionTiming.ts`, all animations `motion-safe:`):
  - month points count up/down (`useCountUp`) in a `points-glow` pill; the scale glides, changes colour by thirds and shines on each move;
  - Done floats "+35" (special: "+45 ⭐" with a star burst) from the card in a fixed layer; a special Done flies a ⭐ to the month total (`StarFlight`; to the top edge when scrolled away); the total pops when it lands; Undo counts down plainly with no float or flight;
  - score and month totals update optimistically (`levelFor` with the answer's `levels`);
  - crossing a level threshold upwards sends the new brush badge flying from the Done into the strip's badge (the strip keeps the old level until it lands, then pulses; crossing again restarts the flight; `aria-live` "Level up: Silver brush"); downwards just switches the badge;
  - the Done that finishes the day fires `Salute` with the member's fireworks (their text, else `settings.saluteText`/"Tubli!"; their colours, else theme; nothing when the admin turned them off) and the "All done" card glows.
  - `prefers-reduced-motion`: values change at once, no float, burst, shine, fireworks, slide or flight (the badge switches with a static ring for 1.5 s).
- **My colours and language:** the member picks the palette (Violet · Ocean · Berry · Forest · Sunset), theme and language only in the top bar; a pick shows at once and goes to `PUT /me/look` (failure → toast, old look back).
  - The look belongs to the member: while logged in, `ThemeContext` uses their look (from `/auth/me`) over the device's `localStorage`, and the header toggles save to the profile, never `localStorage`; logout returns the device's choice. Same for the language: `look.lang` wins over `localStorage 'lang'` (none saved = the device's), the language menu saves `PUT /me/look { lang }` (`I18nContext` `bindMember`, bound by `AuthContext`).
  - Shared PIN, QR, admin and reception keep per-device choices. Stored as `team_members.look` (migration 14), defaults (violet, system) not stored; in backups. The admin only sees a palette dot before each name in Profiles.
- General cleaning task on My day: see Team.

### `/team` "Team"

Admin only (`team`; others redirect home). Tabs Plan · Schedule · Profiles, the tab in the URL (`/team`, `/team/schedule`, `/team/profiles`).

**Plan** (`PlanBoard.tsx`): the selected day in columns Library · Day · Team members. Desktop (`lg`): 1 · 1 · 1.4, viewport height, each column scrolls itself; phones stack them.

- **Library** (`Library.tsx`, `TemplateDialog.tsx`):
  - search (title and description, case/accent-insensitive, `lib/search.ts`; × or Escape clears); while searching, library reorder-by-drag is off.
  - cards: title (⭐), minutes, points, one description line; ✎ Edit, Delete (confirmed; day copies stay); "+" adds one copy to the end of the day pool at once (`POST` without `count`); a drag adds one too.
  - dialog: title, description, minutes (1–600), points (0–10000), special, "One per card". Points follow `suggestPoints` until the admin types their own ("Suggested: N" + "Use suggested").
  - reorder: drag onto another card (`application/x-team-template`) or ↑/↓ in the dialog (`PUT /team/templates/order`). Adding waits for the server; the rest shows at once.
- **Day** (`DayColumn.tsx`): the day's unassigned tasks.
  - Identical copies (`groupDayTasks`, display only) are **one card** with "×n" (from 2) and a stepper (`TaskGroupCard.tsx`): + adds a copy after the group's last, − removes the last (stops at 1; removing the task is ⋮ "Remove from day"), typing 1–50 + Enter/blur adds (`POST`s of ≤ 20) or removes the difference. Dragging a group moves only its first copy. "One per card" tasks never group.
  - Footer: "Total: 1 h 20 min" (this column), "Whole day: 21 h 10 min planned".
  - Jobs fully assigned keep their plan place as a grey card per member ("Room cleaning ×3 · Maria", not draggable). Header "Repeats on the next days" (ⓘ) on days ≥ today with tasks (`dayEntries`).
- **Team members** (`MemberTabs.tsx`, `MemberPanel.tsx`): a tab per non-archived member scheduled that day, plus anyone with tasks but no hours ("Not scheduled"). Label: name + "6 h 50 min / 8 h" (red when over). A label is a drop target (hover ~600 ms opens it); the open tab is state; a member not shown → first tab. Nobody scheduled: "Nobody scheduled — set hours in Schedule".
  - Panel header: name, `LevelBadge` (`dayScore`), planned / scheduled, load bar, red "Overloaded" (allowed), "Done N %". Then the task list.
  - Identical copies are one card "×12 · 1/12 done" (`groupMemberTasks`): the tick ticks the next open copy; drag, "Assign to", "Unassign", "Remove from day" take one copy; the menu adds "Assign all to"/"Unassign all". Tab totals stay per copy.
  - Its stepper uses the Day column as the pool (`planStepper`): + takes an open unassigned copy from the Day or creates one (`POST` with `memberId`); − sends the last open copy back (never below max(1, done)); typing moves/creates the difference.
- **Copy / move** (`Board.tsx`, HTML5 DnD, `useDropTarget`): a library card dropped on Day, a panel or a tab → a copy (`POST /team/days/:date/tasks`, waits for the id); a day task (`application/x-team-task`) dropped on another column → assign/move/unassign (`PATCH … { memberId, index }`, at once). On a card = before it; on the column = last. Optimistic order = the server's (`placeDayTask`).
- **Task card** (`TaskCard.tsx`): title, minutes, points, done tick (admin, any day), ⋮ menu: "Assign to <member>", "Unassign", "Add another" (only while the template exists), "Remove from day"; on Day groups also "Assign all to" and "Remove all from day" (confirmed).

**Schedule** (`Schedule.tsx`, `ScheduleCell.tsx`): one month (opens on the selected day's month), a row per non-archived member, a column per day (weekends tinted, real today outlined).

- Empty = off. Click/Enter gives 8 h; a filled day opens an hours field (step 0.25): Enter/leave saves, Escape cancels, 0 or empty = off, outside 0–24 in quarter hours → toast. Shows at once, `PUT /team/schedule/:memberId/:date { hours }`.
- Per row: month hours and "Fill Mon–Fri with 8 h" (confirmed). Footer "Working" = people per day. No members: "No team members yet. Add them in Profiles."

**Profiles** (`Profiles.tsx`): members in display order (grip: `PUT /team/members/order`), rename in place, "Archived" badge, and per member:

- Change PIN (`PUT /team/members/:id/pin`; their devices log out); Archive/Unarchive (confirmed);
- Fireworks ✨ (text ≤ 12 chars, colour set Theme · Gold · Rainbow · Pink · Ocean · Forest = `SALUTE_PALETTES`, on/off, Preview; `PATCH { salute }`; stored as `team_members.salute`, never with empty text/Theme/on);
- Delete (confirmed; with task history → 409, toast "… has task history. Archive the profile instead.").
- Add member (name + 4-digit PIN). A taken PIN (400 `details.pinTakenBy`) says who has it. Adding, new PIN, delete wait for the server; the rest shows at once.

### `/settings`

Admin only (`pins`; others redirect home).

- PINs of admin, housekeeper, reception (typed twice; another role's PIN → "Another role already has this PIN").
- **Roles** (`RolesCard`): what housekeeper and reception may do (daily stock, checklist, inventory count, general cleaning), a checkbox each, saved at once (`PATCH /settings { rolePermissions }`), Reset to defaults. NAV, redirects and server guards follow it.
- **Housekeeper QR**: Make (shown once, Print, Download PNG), Make a new one (confirmed, revokes the old), Revoke. Encodes `${origin}/?key=<token>` (old `/counter?key=` codes still work). Scanning logs the phone in as the housekeeper (Roles apply, any day selectable). Revoking/remaking logs those phones out; changing the housekeeper PIN does not.
- **Data and backups** (`DataCard`; housekeeper and reception have no Excel/Backup):
  - Excel (from the oldest selectable day): "Stock" sheet (a row per day, Consumption/Income/Stock per item), "Departures" sheet when groups exist (both only with items and days with data), "Cleanings" sheet when rooms exist (a row per room by level: number, type, last cleaning, days ago, who, earlier dates; never = "never"). "No data" only with neither items nor rooms.
  - Backup: JSON download (`GET /data?full=1`, all team history; failure → toast) of everything; refused ("No data to back up yet") only when `hasData` is false.
  - Restore (`restore`): validates with `backupSchema`, asks confirmation (file's items, groups, count locations, rooms with cleanings; counts of 0 left out), then replaces everything.
- Fireworks text (≤ 12 characters, blank = "Tubli!") with Preview; saved for everyone (`PATCH /settings`, `setup`).
- **Team levels** (`TeamLevelsCard`, `team`): "Silver brush from (%)" and "Golden brush from (%)" (1–100, silver < gold, checked before saving) → `PATCH /settings { teamLevels }` (server 400 on silver ≥ gold; equal to defaults 60/85 = not stored). Used by My day (`GET /me/day` `levels`) and the board badges.
- **Room cards** (`RoomSetupCard`, `setup`):
  - "Add room" dialog (number, type, note); "Rooms" list in level order (✎ same dialog, `PATCH` of changed fields, a taken number refused before sending; 🗑 deletes the card with statuses and cleanings, counts stay);
  - the master layout: unit groups (add, rename, drag/↑↓ reorder; can't delete one with units), units (rename, drag/↑↓ reorder and move between groups, "Add unit" per group, remove confirmed), statuses (name + colour; remove confirmed: units go to the first; the last can't go), room types (remove confirmed);
  - cleaning thresholds: green up to N days, yellow up to M, red above (0 ≤ green < yellow, checked before saving).

## Team

Personal housekeeper profiles, a task game, a planning board and a schedule. Code: `shared/src/team.ts`, `db/sqlite/team.ts` (`Db.team`), `/team/*` routes, the admin's Team page (see Pages).

```ts
TeamData {
  members: { id, name, archived?: true, salute?, look?: { palette?, theme?, lang? } }[]  // array order = display order; look never violet/system
  templates: { id, title, description, minutes, points, special?: true, single?: true, kind?: 'cleaning' }[]  // the task library
  days: { [YYYY-MM-DD]: TeamDayTask[] }                    // copies of templates; empty day not stored
  schedule: { [memberId]: { [YYYY-MM-DD]: hours } }        // missing = off
  plans?: { from: YYYY-MM-DD, templateIds: string[] }[]    // daily plan, versioned by date, sorted
  daysFilled?: YYYY-MM-DD[]                                // days filled from the plan or edited (never refilled)
}
TeamDayTask = template fields + { templateId?, memberId? (missing = day pool), doneAt? (ISO time), roomId? (cleaning only) }
```

- Day tasks are copies: editing the library never rewrites history. History is kept `TEAM_HISTORY_DAYS` = 400 days (`pruneTeam`, and `pruneTeamRows` in SQL on every change).
- **Points:** suggested 1 per minute, special (⭐) +50 % rounded (`suggestPoints`); the admin may override.
- **Day progress** (`dayProgress`): percent by minutes (0 tasks → 0), points and stars of done tasks; `allDone` only with at least one task.
- **Load** (`memberLoad`): planned minutes vs scheduled hours; more than hours × 60 is `over` (allowed, red).
- **Daily level** (`dayScore`, `levelFor`): ratio = points of the member's done tasks that day ÷ possible (that day's scheduled minutes at 1 pt/min; no hours → points of their tasks that day), capped at 1, 0 when nothing is possible. Everyone starts each day at Bronze; silver ≥ 60 %, gold ≥ 85 % (`settings.teamLevels`; `teamLevels(settings)` falls back to `DEFAULT_TEAM_LEVELS` unless 1 ≤ silver < gold ≤ 100; a backup with invalid ones drops them). No month level.
- **Month score** (`monthScore`): points and ⭐ of the member's done tasks this month (days ≤ today); resets on the 1st.
- `normalizeTeam` keeps only real values: no empty days, no 0/invalid hours, no `archived: false`, `special: false`, `single: false`; `kind`/`roomId` only on cleaning tasks; exactly one built-in cleaning template (`withCleaningTemplate`, also applied by `fill`).
- **One per card** (`single`): copied into each day task; such copies are never grouped (`groupDayTasks`/`groupMemberTasks`/`myDayGroups`), no stepper. Migration 15.
- **General cleaning task:** one built-in template `tpl-general-cleaning` (`kind: 'cleaning'`, title '' = shown translated until renamed, 60 min, 60 points, always `single`), first in the library (migration 16). Title, description, minutes, points editable; `DELETE` → 409; `single` can't be turned off.
  - Day copies carry `kind`; the admin sets the room (`PATCH …/tasks/:id { roomId }`): a room once per day → 409; on an ordinary task → 400; while done → 409; a removed room reads as none (no FK).
  - Done without an existing room → 409 "Room not chosen yet". Done records a general cleaning of that room in the same transaction (date = task's day, by = assigned member's name else 'Admin', at = `doneAt`); Undo deletes exactly that one (room + date + `at`).
  - `/me/day` gives each cleaning task with a room `room: { id, number, type?, lastCleaned?, notes }` (`TaskRoom`: latest cleaning other than the task's own, last 20 notes); `POST /me/tasks/:id/note` adds a room note (member's name, task's day) once done.
  - A seeded or empty DB with only the built-in counts as empty (`isEmpty`, `hasData`).
  - Screens: library card first with 🧹, no delete, "One per card" locked on. Board card: room field ("Room: —" + "Choose a room", or "Room 305" + broom days-since badge; done = read-only, badge counts to the task's day); the picker lists rooms in level order with search, rooms on another cleaning card that day disabled, "Clear room"; title "General cleaning · 305".
  - My day: "Room 305" + badge (from `lastCleaned`); no room → "Room not chosen yet" (removed → "Room removed — ask the admin"), Done disabled; Done opens the notes window (the room's notes, a note ≤ 500 → Save note, Close); Undo as other tasks.
- **Daily plan:** one entity versioned by date; the plan for day D = the version with the latest `from` ≤ D (`planFor`).
  - Adding, removing or reordering a day's tasks (D ≥ today; assigning doesn't) saves version `from = D` = its distinct templates in Day order (`planFromDay`); earlier and later versions stay.
  - A day (≥ today) never filled or edited gets one unassigned copy of each plan task on its first read (×1, deleted templates skipped, cleaning task without room): `POST /team/days/:date/open` (the board) or `GET /me/day` (today). Any admin edit marks the day filled, so a cleared day stays empty.
  - Board: showing a day ≥ today calls `open` (`openDay` in `StockContext`; the answer shows only when the day is still empty on screen; past days: no call). A reorder within one list also updates `team.plans` on screen at once.
  - Storage: migration 17 `team_plans(from_date, template_ids JSON)`, `team_days_filled(date)` (days planned before it count as filled); pruned with team history, keeping the version in effect.
- Permission `team` is admin-only (not a staff permission).
- **Storage** (migration 11): `team_members`, `team_templates`, `team_day_tasks` (`pos` per day; an `index` places a task among its owner's tasks), `team_schedule` (hours 0 = row deleted). A member with any day task can't be removed (`'notEmpty'`); removing a member drops their schedule.
- **Backups:** `StockData.team` is in the daily snapshot and Backup (`GET /data?full=1`, never the polled `rawData`). A restored file **without `team`** (older backups) keeps the stored team; with it, the team is replaced. `npm run seed -- --force` replaces it with an empty team.
- **`GET /data`** sends `team` only to a session with `team` (admin); absent for others. The polled answer is **windowed**: `team.days` only from `today − HISTORY_DAYS − 2` on (future days all), `members`, `templates`, `schedule` in full (`snapshot({ teamFrom })`). `?full=1` has every day. Optimistic edits only touch days inside the window.
- **`/me/day`** and done/undo never read the whole dataset: `db.team.member`, `memberDayTasks` (today) and `memberMonth` (done tasks + schedule of the month) feed `monthScore` and `dayScore`.

## Known weak spots

- A done General cleaning task's `lastCleaned` can vanish: once the task's cleaning exists, the room's older cleanings past `HISTORY_DAYS` are pruned (`pruneCleanings` keeps only the latest), and Undo doesn't bring them back.
- **`StockContext`:** any change re-renders every page that uses `useStock()`.
