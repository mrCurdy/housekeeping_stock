# Behaviour

How the app works: the data model, the stock calculation, each page and the known weak spots. Read
the section your change touches. Where the files are: `docs/structure.md`.

## Data model

`StockData` is also the backup file format. It's stored in SQLite tables (see the `sqlite-db` skill).

```
items:        [{ id, name, names?, multipliers: { [groupId]: qtyPerDeparture } }]
records:      { [itemId]: { [YYYY-MM-DD]: { c?, i?, m?, mc? } } }
groups:       [{ id, name }]
groupRecords: { [groupId]: { [YYYY-MM-DD]: { d } } }
locations:    [{ id, name }]                                   // rooms where stock is counted
counts:       { [YYYY-MM-DD]: { [locationId]: { [itemId]: number } } }   // missing = not counted
tasks:        [{ id, name, description, added?, removed?, earlier?: [{ name, description, until }], group? }]  // checklist, display order within a group
taskGroups:   [{ id, name }]                                   // checklist group cards, display order; never empty ('default', name '' = "Tasks")
checks:       { [YYYY-MM-DD]: { [taskId | taskId#lineKey]: ISO time ticked } }  // missing = not done
notes:        { [YYYY-MM-DD]: string }                         // note for the next shift
stockCards:   ['departures' | 'items' | 'overview']            // Stock page card order; [] = default, missing cards follow (stockCardOrder)
settings:     { saluteText?, cleanGreenDays?, cleanYellowDays?, rolePermissions? } // app-wide preferences (key/value table; rolePermissions as JSON); missing = default (DEFAULT_SALUTE_TEXT, DEFAULT_CLEAN_DAYS 15/29, DEFAULT_ROLE_PERMISSIONS; never stored equal to it)
rooms:        [{ id, number, type?, note? }]                   // room cards; shown level by level (sortByLevel); note ≤ ROOM_NOTE_MAX (500)
roomTypes:    [{ id, name, names? }]                                 // dropdown order
roomUnits:    [{ id, name, names?, group }]                          // master layout every room shares, display order within its group
roomUnitGroups: [{ id, name, names? }]                               // unit groups ("Bathroom"…), display order; [] only without units; 'units' (name '' = "Units") = where old units went
roomStatuses: [{ id, name, color, names? }]                          // color ∈ ROOM_COLORS (10, green/yellow/red first); [] = DEFAULT_ROOM_STATUSES
unitStatus:   { [roomId]: { [unitId]: { status, by, at, note? } } }  // current status only; missing = first status
cleanings:    { [roomId]: [{ date, by }] }                     // newest first; older than HISTORY_DAYS pruned except each room's latest
roomNotes:    { [roomId]: [{ id, date, by, text }] }           // notes left with a cleaning (its day) or on their own (today), with the name; newest first; never pruned
```

- **Names in several languages** (items, room types, room units and unit groups, room statuses; not stock groups, count locations, task groups, room numbers or notes): `name` is the base name (what was first typed; old data and backups have only it), `names?: { en?, et?, ru? }` the per-language versions (`names.ts`). Every language without a version shows the base name (`displayName`). `normalizeStockData` drops blank versions (one equal to the base is kept: it confirms the base text in that language). **Rename rule:** a rename sends the UI language (`lang` in the `PATCH` body) and changes only that version (`renameIn`; saving the base name stores it as that language's version); a body without `lang` sets the base name. **Create rule:** a create (`POST` of an item, room type, unit, unit group or status) also sends `lang` and stores the base name **and** that language's version (`createdName`), so a new name is never marked in the language it was typed in; the other languages fall back to the base and stay marked. A create without `lang` (old clients) sets only the base name. The client adds the same version to the created row, so the mark never flashes. Stored as a nullable `names` JSON column (migration 7, which leaves the old names untouched). **Missing translations (admin only):** a name is missing in a language without its own version there (`hasOwnName`), so every old name is missing in all three until the admin saves it in each; `localizeNames` sets `nameMissing: true` on it (shown data only, never stored or sent), except a never-renamed (no `names`) empty name (the default unit group, shown as "Units") or default status with its default name, which the app translates itself. The admin sees it in `text-untranslated` with a tooltip; Enter in its unchanged name field (`CommitInput confirmUnchanged`) saves it as that language's version.
- **Room unit groups:** every unit is in a group (`group`; missing or unknown = the default group `units`, `unitGroupOf`). `unitGroupList` = the stored groups plus that default while a unit needs it; `normalizeStockData` stores it, so an old backup's units all land in one unnamed group (migration 8 does the same for an old `stock.db`, creating the group only when units exist). A group with units can't be deleted (`removeUnitGroupIn` → 'notEmpty', 409). One `pos` orders all units (so also within a group), groups have their own.
- **Record fields:**
  - `d`: departures for a group on that day.
  - `c`: extra consumption, added on top of auto consumption (there's no UI for it at the moment).
  - `mc`: manual consumption, which replaces auto + extra.
  - `i`: income.
  - `m`: a manual stock count, which resets the running total to this value for that day.
- New IDs are UUIDs. Older data has timestamp IDs (`'1792…'`, `'g_…'`, `'l_…'`). Both are plain strings.
- Checklist ticks and notes older than `CHECKLIST_DAYS` (30) are deleted by the driver (the `pruneChecklist` rule, on start and with every write).
- Room cleanings older than `HISTORY_DAYS` are deleted by the same `prune`, except each room's latest (`pruneCleanings`; cheap check: a room with an old cleaning and more than one).
- **Stock data older than 30 days is removed; counts carry the totals over.** The driver's `prune` (on start, with every write, so also after a Restore) drops records, departures and room counts before `keepFrom` = today − `HISTORY_DAYS` − 2 (2 days before the oldest selectable day, for a server/client date difference around midnight) and writes the day before it, K, as one carried-over `m` per item (`pruneStock`). A cheap `date < K` check means it really runs about once a day; that day's backup was taken before it. The Excel export starts at the oldest selectable day, so K isn't exported.
- **Task changes apply from a day onwards** (the day shown on `/checklist`). Earlier days keep their list, wording and ticks.
  - A task is on day D when `added ≤ D < removed`.
  - `earlier` holds old wordings, each used before its `until`; the top-level name/description is the current one.
  - Removing a task on the day it was added deletes it. Otherwise it gets `removed` and loses only its ticks from that day on.
  - `pruneTasks` forgets history older than 30 days.
  - Groups and a task's group are not tracked per day: a rename or a move shows on past days too. A task without a (known) group is in the `default` group, or the first group once that is deleted (`groupOf`); new tasks store their group.
  - Tasks from before this existed have no `added` and show on every past day.
- **Task instructions** are plain text with note-app lists, nested by 2 spaces: `- item`, `1. item`, `- [ ] item` (`noteText.ts`).
  - A checklist line is ticked per day under `checks[date]['<taskId>#<key>']`. The key is a hash of the line's text (plus its occurrence), so rewording a line clears its tick.
  - Line ticks don't tick the task; the row shows "1/3" next to the name.
- **Removing things:**
  - a group drops its departures and multipliers;
  - an item drops its records and counts;
  - a room keeps its counts, which still count in the totals (shown as "Removed rooms").
  - a room unit drops its statuses on every card; a room status resets its units to the first status (the last one can't be removed); a room type is cleared on its cards; a room card drops its statuses, cleanings and notes (`rooms.ts`).

## Stock calculation

`dayFigures(item, date, prevTotal)` is the single source of the stock rules.

- **End-of-day total**, in order of precedence:
  1. `m` (typed on the Stock page);
  2. `roomSum()` (the sum of that day's room counts, including removed rooms);
  3. the calculation `total = prevTotal + i - consumption`.
- **Consumption** is `mc` if set, otherwise auto + `c`, where auto = Σ over groups of `multipliers[g] × d`.
- A manual count `m` is intentionally the end-of-day figure, so that day's income and consumption are ignored (confirmed by the user).
- Totals are never stored.
  - `calculateTotal` replays from the latest count (`m` or room counts) on or before the day, since a count closes the past; with no count it replays from the earliest record date. Each item's counted days are listed once per `createStockMath`.
  - `series(item, toDate)` returns every day in one pass; the Overview and the Excel export use it.
- Negative totals are shortages (`val-short`).

## Pages

- **`/stock`:** three cards in the order in `stockCards`, then the legend. While Departures and Stock are next to each other they share a row on wide screens (1fr / 2fr, in their order); the Overview always takes a full row.
  - With `setup` permission (admin) each card header has a grip: drag it onto the card whose place it should take (the card follows the pointer and the target is outlined), or press ↑/↓ on it. The order is the same for everyone (`PUT /stock-cards/order`). Hidden cards (Departures without groups, Overview without items) keep their place in the saved order.
  - Departures per group (⚙ opens items-per-departure).
  - Items with Consumption / Income / Total stock for the selected day. × clears a manual value. The page needs `daily` (by default only the admin); the disabled fields with no × for a role without it remain as a fallback. Totals from room counts are blue, with a "2/3 rooms" caption.
  - The Overview (`OverviewCard`):
    - has one column per navigable day up to tomorrow (further only to the selected day or the last future day with an entry) and scrolls sideways with item names pinned, on a full-size scrollbar (`scrollbar-thick`);
    - centres the selected day;
    - shows "—" on days without consumption, income or a count (at the user's request).
    - an item's name opens it like a task's instructions: one row per room with that day's count ("—" when not counted), and a "Removed rooms" row when those have counts in view (the sum is the item's own row). The open list ends with a stronger border.
- **`/counter`** shows all rooms (items × rooms + Sum). **`/counter/:locationId`** is one room's list, so each floor bookmarks its own URL.
  - Typing creates a draft (`useCountDrafts`, kept in `Counter`, so switching rooms keeps unsaved numbers).
  - Save or Enter calls `setCount`, then focuses the next item.
  - Row states: empty / draft / saving / saved / error.
  - Leaving with unsaved drafts triggers `beforeunload`.
  - Saving a room's last uncounted item plays the fireworks (`Salute`); re-saving a counted item doesn't.
  - Rooms are managed under "Manage rooms".
- **`/checklist`:**
  - The same tasks every day, ticked per day (so each day starts empty), with the tick time shown. Tasks with a description open accordion-style.
  - Below them, "Notes for the next shift" shows the previous day's note read-only above this day's `CommitTextarea`.
  - Tasks are split into group cards ("Before 11", "Service"…), one `default` group to start with. Each card shows its own progress. With `tasks` permission: "Add group" below the cards; ✎ in a card's header renames it or deletes it (confirmed; its tasks move to the group above; the only group can't be deleted); the header grip drags the card (or ↑/↓). Roles without `tasks` don't see empty groups.
  - "New task" in each card adds to that group. While the whole checklist is empty the one card shows the empty state.
  - ✎ opens a task in place (`TaskEditor`: name, instructions, ↑/↓, remove, all from that day on). It saves only on Save, never on blur, because always-editable name fields led to accidental renames.
  - The instructions editor (`NoteEditor`) has buttons for bulleted / numbered lists, checklists, indent and outdent. Enter continues a list, Enter on an empty item ends it, Tab/Shift+Tab indent list lines.
  - When the user ticks a group's last task (not when a finished day is opened or polled), fireworks spell `settings.saluteText` (default "Tubli!"). Checklist lines inside instructions don't count.
  - With `tasks` permission each row has a grip: drag it (mouse or touch; the page scrolls near the screen edges), also onto another group's card (it gets a ring and a drop line), or press ↑/↓ on it (past a card's edge it moves to the neighbouring group). The order and the group are global (`PUT /tasks/order`), not per day.
- **`/rooms`** "Room statuses" (`setup` permission: admin only, anyone else is redirected to `/cleaning`; no general cleanings here): one card per room, level by level, then by number (`sortByLevel`), in a 1/2/3-column grid.
  - The search (shown when rooms exist, not remembered): "Enter a room number". Room numbers only (not types), from the first digit (`3` → 301, 315, not 103), any case; phones get the number keypad (`inputMode="numeric"`). While typed it searches every level (the selected level applies again once cleared); sort and hide-green still apply. × clears it.
  - The filter bar (shown when rooms exist; remembered per device): "All" or one level (the levels come from the rooms' first characters); the sort toggle Needs attention first (red, yellow, extra colours, green), pressing it again goes back to level order (an old stored cleaning sort loads as level order); "Hide all-green rooms" (only with units; unit statuses only, not the cleaning colour). When nothing matches: "No rooms match" with Show all (clears the search, resets the level and hide-green, keeps the sort).
  - Full cards or compact tiles (the "View" toggle in the bar, remembered with the filters; with nothing stored phones start compact). Compact: a dense grid of square tiles (number, type, wrench = worst unit status colour). Tapping a tile opens it as its full card on its own grid row (`col-span-full`; from `sm` up capped at `max-w-xl` and centred); only one is open, tapping another switches, × closes it. The open room isn't remembered and closes when the filters or search hide it.
  - A card: number, type, its note (saved on blur), each master unit (group by group, a small heading per group once there are several) with its status (missing = the first) tinted in the status colour, with the note, who and when of the last change.
  - Changing a status opens `WhoDialog` (name required, optional note). Cancel sends nothing.
  - ✎ edits the number and type, or deletes the card (confirmed). A number another card has shows an error.
  - Rooms are added only by the admin, in Settings. Without units: a notice (the admin gets an "Open Settings" link). Without rooms: an empty state pointing to Settings.
- **`/cleaning`** "General cleaning" (`cleaning` permission: admin and housekeeper, a QR session included; reception doesn't get it): general cleanings in a dense grid of small square tiles (4 columns on a phone up to 12), the same on every screen (no Full / Compact).
  - A tile: the room number, and under it a broom with the days since the latest general cleaning (`0` today, counted from the real today, not the date switcher), coloured green / yellow / red by the thresholds; never cleaned = "—" in red. Its accessible name says it in words (`cleaningText`).
  - The room search as on `/rooms` (not remembered); the level buttons and "Dirty first" (most days first, never cleaned on top, ties in level order; pressed again = level order), both remembered per device. No match: "No rooms match" with Show all (clears the search and the level, keeps Dirty first).
  - Tapping a tile opens `CleaningDialog`: room number and type, the latest cleaning ("Cleaned 12 days ago · Anna" / "No general cleaning yet"), the last 10 cleanings, a required "Your name" (prefilled from `localStorage['rooms.who']`), an optional "Note" under it (up to 500 characters) with an "Add note" button below it, and Cancel / Choose date / Cleaned today (on phones Cancel hides, the × closes, and the two share one row). Cleaned today: `POST /rooms/:id/cleanings` with today's date (and the note), then the fireworks play (`Salute`, the Settings text). Choose date: "When was room N cleaned?" with a date field (yesterday preset, `max` today) and Back / Mark cleaned: that day is sent (fireworks only if it is today); an earlier day goes behind any later cleaning, so the latest stays the latest. Back keeps the typed note. Cancel and Back send nothing.
  - A note is saved with a cleaning, dated that cleaning's day with its name, or on its own with "Add note" (needs the name and a note): `POST /rooms/:id/notes`, dated today, no cleaning, no fireworks; the field clears, a "Note saved" toast shows and the dialog stays open. Below the buttons, "Notes" lists all of the room's notes, newest first ("date · who", then the text; a scroll box). Notes are kept forever (not pruned with cleanings), go with backups, and are deleted with their room card. The admin (`setup`) has ✎ (edit in place, Save / Cancel; saving it blank deletes it) and 🗑 (confirmed) on each; the housekeeper only reads them.
  - No rooms: the admin gets an "Open Settings" link, the housekeeper "Ask the admin to set this up."
- **`/my-day`** "My day" (member sessions only: a personal-PIN login; NAV `needsMember`, first in NAV so it is their home page; the shared housekeeper PIN, QR and the other roles have no entry and are redirected): phone first. A greeting by the time of day ("Good morning, Anna" before 12, afternoon before 18, evening after) with today's date; the score strip (the month's points and ⭐ stars, then today's level name Bronze/Silver/Golden brush and "Today: 47 %"); today's scale ("30 min / 1 h · 50 %", all done: "All done · 6 h 20 min · 100 %"); the member's task cards (title, description, minutes, points, ⭐ when special) with a big Done, done ones tinted with ✓ and Undo. Identical copies (same template, title, minutes, points, ⭐; `groupMemberTasks` in `lib/taskGroups.ts`, done and open together) show as **one card**: "35 min each · 35 points each", "1/12 done" with a segmented bar; Done ticks the next open copy (plan order), Undo (next to Done once one is ticked) unticks the latest ticked copy, each one request with its own float/star/level-up; at "12/12 done ✓" it is done (issue 026). Cards show open tasks (groups with an open copy) first in the planned order, then done ones by `doneAt`, newest last (`myDayGroups`, display only: the server order never changes); on Done/Undo the card slides to its new place after ~300 ms (`useFlip`). The "+N" float and the special star burst play in a fixed layer where the card was at the tap, so the slide doesn't hide them. A special Done sends a ⭐ flying from the card to the month total (`StarFlight`, after the burst; to the screen's top edge when the total is scrolled away); the total counts it and pops only when it lands; Undo counts down at once with no flight. Reduced motion: nothing flies or slides, order and counts change at once (issue 021). No tasks: "No tasks for you today yet". Done/Undo shows at once (`dayProgress`), sends `PUT /me/tasks/:id/done`, the answer replaces the state; a failure → toast and reload. Refreshed every 15 s and on focus (`useMyDay`, not `StockContext`).
  - Game layer (issue 011): the month points count up/down (`useCountUp`); the strip shows today's `LevelBadge` (brush in bronze/silver/gold) and "next level at 85 %" (none at gold). The scale glides, steps its colour (warning < 34 % ≤ info < 67 % ≤ primary < 100 % = success) and a shine runs across on each move. Done floats a big "+35" (special: "+45 ⭐" and a star burst) up from the card, rising ~80 px over 1.8 s; the month points count over 1.2 s, growing and turning primary while they rise, in a glowing `points-glow` pill that covers the word it overlaps (issue 032; Undo counts down plainly); all timings in `pages/myday/motionTiming.ts`; Undo counts down, no float. Today's score and the month's points/⭐ move optimistically with the tap (`levelFor` with the answer's `levels`); a Done that crosses one of today's thresholds (only up: an Undo below just switches the badge) sends the new level's brush badge flying (issue 030, replacing 023's full-screen card: no backdrop, nothing covered, taps go through): it pops up at the tapped Done at 0.6×, grows to 1.6× while rising (0.45 s), holds (0.25 s), then shrinks to the badge's size along an arc into the strip's badge (0.7 s; to the top edge when the strip is scrolled away); the strip keeps the old level until it lands, then switches and pulses once; a level crossed again while one flies restarts the flight; screen readers get an `aria-live` "Level up: Silver brush"; the Done that finishes the day fires the `Salute`: the member's fireworks (issue 012: their text, else `settings.saluteText`/"Tubli!"; their colour set, else the theme colours; nothing when the admin turned them off) and the "All done" card glows. With `prefers-reduced-motion`: values change at once, no float, burst, shine or fireworks, no level flight (the badge switches at once with a static ring for 1.5 s) (all animations are `motion-safe:`).
  - My colours (issue 014): the member picks colours only with the top bar's palette (Violet · Ocean · Berry · Forest · Sunset) and theme toggles (My day has no own button since issue 020). A pick shows at once and goes to `PUT /me/look` (a failure → toast, the old look back). The look belongs to the member, not the device: while a member is logged in, `ThemeContext` uses their look (from `/auth/me`) over the device's `localStorage` choice, and the header palette/theme toggles save to the profile too, never `localStorage`; logging out returns the device's own choice. The same goes for the **language** (issue 035): the member's saved `look.lang` wins over the device's `localStorage 'lang'` (none saved yet = the device's language until they pick one), the header language menu saves it with `PUT /me/look { lang }` (failure → toast, old language back), and logout returns the device's language (`I18nContext` `bindMember`, bound by `AuthContext`). The shared PIN, QR, admin and reception keep the per-device choice (colours and language). Stored as `team_members.look` (migration 14), defaults (violet, system) never stored; carried by backups. The admin only sees it: a palette dot before each name in Profiles.
- **`/team`** "Team" (admin only, `team`; others are redirected to their home page): tabs Plan · Schedule · Profiles, the tab in the URL (`/team`, `/team/schedule`, `/team/profiles`) so a reload keeps it.
  - **Plan**: the selected day (the usual day switcher, top right) in three columns Library · Day · Team members (`PlanBoard.tsx`). On desktop (`lg`) the columns are fixed (1 · 1 · 1.4), the board is the viewport height minus the header, and each column scrolls on its own; nothing scrolls sideways. Phones stack them.
    - **Library** (`Library.tsx`): a search on top (title and description, case- and accent-insensitive via `lib/search.ts`, × or Escape clears, "No tasks match"); reordering library cards by drag is off while a search is active (dragging them to the board still works).
    - **Day** (`pages/team/DayColumn.tsx`): the day's unassigned tasks in order; identical copies (same template, title, minutes, points, ⭐ and done state; `groupDayTasks` in `lib/taskGroups.ts`, display only, still one stored row per copy) show as **one card** where the first copy is (except "one per card" tasks: every copy its own card, no ×n, no stepper; issue 036), with a "×n" badge (from 2) and a stepper in the card's bottom-right corner under ⋮ (`TaskGroupCard.tsx`, also on single tasks; issue 029): at one copy only "+", from two copies "− [n] +" (back at 1 the − and the number hide again). + adds one copy after the group's last (`POST`, count 1), − removes the last copy and stops at 1 (removing the task is the ⋮ menu's "Remove from day"), typing 1–50 + Enter/blur (clamped) adds (in `POST`s of at most 20) or removes the difference; + is disabled once the template is gone. Dragging a group card moves only its first copy (the badge drops by one). Employee panels group too, see the task card; a footer that stays visible: "Total: 1 h 20 min" (this column) and "Whole day: 21 h 10 min planned" (every task of the day).
    - **Team members** (`MemberTabs.tsx` + `MemberPanel.tsx`): one tab per non-archived member scheduled that day (hours > 0), plus anyone with tasks that day but no hours ("Not scheduled"). Header: name, the member's `LevelBadge` for the board's selected day (`dayScore`, `settings.teamLevels`), "6 h 50 min / 8 h", a load bar, "Overloaded" and red when planned > scheduled (allowed), "Done N %" (`dayProgress`). Tab label: name + "6 h 50 min / 8 h" (red when over); the open tab's panel has the header and the task list (own scroll); the tab strip scrolls sideways inside the window when many. A tab label is a drop target (assign/move/copy to that member, appended, without switching tab); hovering a label ~600 ms while dragging opens it. The picked tab is kept while the board is open (state, not storage); a member not shown on the chosen day → the first tab. Nobody scheduled → "Nobody scheduled — set hours in Schedule" (link to the tab).
    - **Copy / move** (`Board.tsx`, native HTML5 DnD, `useDropTarget` highlights the target): a library card dropped on Day, a member's panel or tab label → a copy there (`POST /team/days/:date/tasks`, waits for the id); a day task (`application/x-team-task` = task id) dropped on another column → assign / move / unassign (`PATCH … { memberId, index }`, at once). Dropping on a card puts it before that card (reorder within a column too); on the column, last. Optimistic order = the server's (`placeDayTask`).
    - **Task card** (`TaskCard.tsx`): title (⭐), minutes, points, a done tick (admin, any day: `PUT …/done`), and a ⋮ menu (keyboard/touch): "Assign to <member>", "Unassign", "Add another" (one more copy of the same template for the same owner, placed right after it; only while the template is still in the library), "Remove from day"; on a Day group card also "Assign all to <member>" next to each "Assign to <member>" (one copy), "Add another" goes after the group's last copy and "Remove all from day" (confirmed) replaces "Remove from day". In a member panel identical copies (done and open together, `groupMemberTasks`) are one card "×12 · 1/12 done" (issue 026): the tick ticks the next open copy (unticks the latest done one when all are done); dragging, "Assign to", "Unassign" and "Remove from day" take one copy (the last open one, else the last); the menu adds "Assign all to <member>" and "Unassign all"; tab totals stay per copy. The member card (single copies too) has the same stepper (only "+" at one copy), but the Day column is its pool (issue 028, `planStepper` in `lib/taskGroups.ts`): + assigns one of the Day's open unassigned copies of the same job (Day ×10 → ×9, `PATCH memberId`), or, when the Day has none, creates one for the member (`POST` with `memberId`); − sends the member's last open copy back to the Day (never below max(1, done copies), − disabled there; the last copy leaves only via ⋮ Unassign / Remove from day); typing (max(1, done)–50, Enter/blur) moves or creates the difference in one go. Without the template + only takes from the Day. Day totals, tab labels and the load bar follow at once. Library cards have a "+" icon button (aria "Add <title> to day", issue 029): one click adds one copy to the end of the day pool at once (`POST` without `count`, no popover); it appears when the server answers. More copies: the Day card's +. Drags still add one copy.
    - **Library** (`pages/team/Library.tsx`, `TemplateDialog.tsx`): the task templates in order, each card with title (⭐ when special), "35 min", "35 pts" and one muted line of description; ✎ Edit and Delete (confirmed; day tasks already copied from it stay). "New task" / ✎ open the dialog: title, description, minutes (1–600), points (0–10000), special, "One per card" (off by default, hint "Each copy is its own card; no ×n."; issue 036). Points follow `suggestPoints(minutes, special)` (1 per minute, special +50 % rounded) until the admin types their own; then "Suggested: N" + "Use suggested" go back. Reorder: drag a card onto another (HTML5 DnD; the drag carries `application/x-team-template` = template id, for the day pool), or ↑/↓ in the edit dialog (both `PUT /team/templates/order`). Adding waits for the server (`POST /team/templates`); edit (`PATCH`), delete and reorder show at once.
  - **Schedule** (`pages/team/Schedule.tsx`, `ScheduleCell.tsx`): one month (‹ month ›, opens on the selected day's month), a row per non-archived member (display order, the name column stays put while the grid scrolls sideways inside its card), a column per day with its weekday letter (weekends tinted, the real today outlined). Empty = off: a click or Enter gives 8 h; a filled day opens a small hours field (step 0.25): Enter or leaving it saves, Escape cancels, 0 or empty = off, anything outside 0–24 in quarter hours → a toast, nothing saved. Each change shows at once and sends `PUT /team/schedule/:memberId/:date { hours }` (`setHours`). Per row: the month's total hours and "Fill Mon–Fri with 8 h" (confirmed; weekdays not already at 8 get 8, one request each; weekends stay). Footer "Working": how many people work each day (blank = nobody). No members: "No team members yet. Add them in Profiles."
  - **Profiles** (`pages/team/Profiles.tsx`): the members in display order (drag the grip: `PUT /team/members/order`), the name renamed in place, an "Archived" badge, and per member Change PIN (a dialog: `PUT /team/members/:id/pin`, their devices are logged out), Archive / Unarchive (confirmed, `PATCH { archived }`) Fireworks (✨, admin only: a dialog with the text they spell (up to 12 characters, placeholder = the app's salute text), a colour set (Theme · Gold · Rainbow · Pink · Ocean · Forest, fixed palettes `SALUTE_PALETTES`), "Fireworks on", and Preview that plays them right there; Save → `PATCH { salute }`, shown at once; stored as `team_members.salute` and carried by backups, never with empty text / Theme / on) and Delete (confirmed; a member with task history answers 409 → a toast "… has task history. Archive the profile instead.", the member stays). Below: Add member (name + 4-digit PIN, `POST /team/members`). A taken PIN (400 `details.pinTakenBy`) shows who has it: the admin, the housekeeper, reception or another team member. Adding, a new PIN and deleting wait for the server; rename, archive and reorder show at once.
- **`/settings`** (admin only, `pins`; others are redirected to their home page):
  - The admin, housekeeper and reception PINs (each new PIN typed twice; another role's PIN → "Another role already has this PIN").
  - **Roles** (`RolesCard`): what housekeeper and reception may do (daily stock, checklist, inventory count, general cleaning), one checkbox per role; saved at once (`PATCH /settings { rolePermissions }`), Reset to defaults (disabled while they are the defaults). The NAV, redirects and server guards follow it.
  - The housekeeper QR code: Make (shown once, with Print and Download PNG), Make a new one (confirmed; revokes the old one) and Revoke. It encodes `${origin}/?key=<token>` (older printed codes with `/counter?key=` still work). Scanning it logs the phone in as the housekeeper without a PIN: it gets the housekeeper's pages and permissions (Settings → Roles), lands on the housekeeper's home page and can pick any day. Revoking or remaking it logs out those phones; changing the housekeeper PIN does not.
  - **Data and backups** (`DataCard`; Settings is admin-only, so housekeeper and reception have no Excel or Backup):
    - **Excel:** from the oldest selectable day: a "Stock" sheet with one row per day and Consumption/Income/Stock per item, plus a "Departures" sheet when groups exist (both only with items and days with data), and a "Cleanings" sheet when room cards exist: one row per room, level by level (`sortByLevel`), with number, type, last general cleaning, days ago, who and the earlier kept dates (newest first); never cleaned → "never", days and who empty. It says "No data" only with neither items nor room cards.
    - **Backup:** a JSON download (`GET /data?full=1`, so all team history; a failure → toast) of everything, room cards, unit statuses, cleanings and room notes included. Refused ("No data to back up yet") only when `hasData` is false.
    - **Restore** (`restore` permission): validates with `backupSchema`, asks for confirmation (the file's items, departure groups, count locations and room cards with how many have cleanings, counts of 0 left out), then replaces everything: counts, room statuses and cleanings included.
  - The fireworks text (up to 12 characters, blank = "Tubli!"), with a Preview button. Saved for everyone (`PATCH /settings`, `setup` permission).
  - Team levels (`TeamLevelsCard`, `team` permission): "Silver brush from (%)" and "Golden brush from (%)" (1–100, silver < gold, checked before saving; "Save levels" only when changed) → `PATCH /settings { teamLevels }` (the server refuses silver ≥ gold with 400; equal to the defaults 60/85 = not stored). Used by My day (`GET /me/day` `levels`) and the board's badges.
  - Room cards (`RoomSetupCard`, `setup` permission): "Add room" (a dialog: number, type, note; Cancel sends nothing), the "Rooms" list (level order; ✎ edits number/type/note in the same dialog, `PATCH` with only the changed fields, a number taken by another room refused before sending; 🗑 deletes the card with its unit statuses and cleanings after a confirm, counts stay), and the master layout every room shares. Units in groups ("Bathroom", "Electronics"…: add, rename in place, drag the grip or ↑/↓ to reorder groups; a group with units can't be deleted, a message says to move them first; units: rename in place, drag the grip (mouse or touch) or ↑/↓ to reorder and to move into another group, "Add unit" in each group, remove confirmed: drops their statuses on every card), statuses (name + a colour from the 10, green/yellow/red first; remove confirmed: its units go back to the first; the last one can't be removed), room types (remove confirmed: cleared on its cards), and the cleaning thresholds (green up to N days, yellow up to M, red above; 0 ≤ green < yellow, checked before saving).

## Team

Personal housekeeper profiles, a task game, a planning board and a schedule (stage issues 001–014).
So far: the shared layer (`shared/src/team.ts`), the storage (`db/sqlite/team.ts`, `Db.team`), the `/team/*` routes and the admin's **Team** page with its Profiles tab (`/team`, see Pages).

```ts
TeamData {
  members: { id, name, archived?: true, salute?, look?: { palette?, theme?, lang? } }[]  // array order = display order; look = the member's own app colours (issue 014, never violet/system) and language (issue 035, en/et/ru)
  templates: { id, title, description, minutes, points, special?: true, single?: true, kind?: 'cleaning' }[]   // the task library; single = one per card (issue 036); kind = the built-in General cleaning (issue 037)
  days: { [YYYY-MM-DD]: TeamDayTask[] }                    // copies of templates; empty day not stored
  schedule: { [memberId]: { [YYYY-MM-DD]: hours } }        // missing = off
  plans?: { from: YYYY-MM-DD, templateIds: string[] }[]   // the daily plan, versioned by date, sorted (issue 039)
  daysFilled?: YYYY-MM-DD[]                                // days filled from the plan or edited (never refilled)
}
TeamDayTask = template fields + { templateId?, memberId? (missing = day pool), doneAt? (ISO time), roomId? (cleaning tasks only) }
```

- Day tasks are copies: editing the library never rewrites history. History is kept
  `TEAM_HISTORY_DAYS` = 400 days (`pruneTeam`).
- **Points:** suggested 1 per minute; a special (⭐) task +50 % rounded (`suggestPoints`). The
  admin may override.
- **Day progress** (`dayProgress`): percent by minutes (0 tasks → 0), points and stars of the done
  tasks, `allDone` only with at least one task.
- **Load** (`memberLoad`): planned minutes vs scheduled hours; more than hours × 60 is `over`
  (allowed, shown red).
- **Daily level** (`dayScore`, `levelFor`; issue 024): ratio = points of the member's done tasks that
  day ÷ possible (that day's scheduled minutes, 1 pt/min; no hours that day → the points of their
  tasks that day), capped at 1, 0 when nothing is possible. Everyone starts each day at Bronze;
  silver ≥ 60 %, gold ≥ 85 % (`settings.teamLevels`, not stored when equal to `DEFAULT_TEAM_LEVELS`;
  `teamLevels(settings)` falls back to the defaults unless 1 ≤ silver < gold ≤ 100; a backup with
  invalid ones drops them). There is no month level.
- **Month score** (`monthScore`): only the points and ⭐ of the member's done tasks this month
  (days ≤ today); resets on the 1st.
- `normalizeTeam` keeps only real values: no empty days, no 0/invalid hours, no `archived: false`,
  `special: false` or `single: false`; `kind`/`roomId` only on cleaning tasks; exactly one built-in
  cleaning template (`withCleaningTemplate`, also applied by `fill`).
- **General cleaning task** (issue 037, server side; screens in 038): one built-in template
  `tpl-general-cleaning` (`kind: 'cleaning'`, title '' = shown translated until renamed, 60 min,
  60 points, always `single`), put first by migration 16 and always in the library: title,
  description, minutes, points editable; `DELETE` → 409, `single` can't be turned off. Its day copies
  carry `kind` and the admin sets their room (`PATCH …/tasks/:id { roomId }`; a room once per day →
  409; not on an ordinary task → 400; not while done → 409; no FK, a removed room reads as none).
  Done without a (still existing) room → 409 "Room not chosen yet". Done records a general cleaning
  of that room in the same transaction (date = the task's day, by = the assigned member's name, else
  'Admin', at = `doneAt`), so `/cleaning` shows it like any other; Undo deletes exactly that one
  (room + date + `at`). `/me/day` gives each cleaning task with a room `room: { id, number, type?,
lastCleaned?, notes }` (`TaskRoom`: the latest cleaning other than the task's own, the last 20
  notes); `POST /me/tasks/:id/note` adds a room note (the member's name, the task's day) once done.
  A seeded or empty DB counts as empty with only the built-in (`isEmpty`, `hasData`).
  **Screens (038):** in the library first, 🧹, no delete, "One per card" on and locked. A board card
  shows a room field ("Room: —" warning + "Choose a room", or "Room 305" + the broom days-since badge;
  done = read-only, its badge counts to the task's day from the cleaning before it); the picker
  lists rooms in level order with a search, rooms on another cleaning card that day disabled ("on
  another card"), "Clear room". The title reads "General cleaning · 305". My day: "Room 305" big +
  badge (from `lastCleaned`); no room → "Room not chosen yet" (removed → "Room removed — ask the
  admin"), Done disabled; Done opens the notes window (the room's notes, a note ≤ 500 → Save note,
  Close); Undo as other tasks.
- **One per card** (`single`, issue 036): copied into each day task like the title; such copies are
  never grouped (`groupDayTasks`/`groupMemberTasks`/`myDayGroups` give each its own card) and their
  cards have no stepper. Off by default ("several copies allowed"). Migration 15 (`single` INT 0/1
  on `team_templates` and `team_day_tasks`).
- **Daily plan** (issue 039, server side; board in 040): one entity versioned by date; the plan
  for day D = the version with the latest `from` ≤ D (`planFor`). Adding, removing or reordering a
  day's tasks (D ≥ today; assigning doesn't) saves version `from = D` = its distinct templates in
  Day order (`planFromDay`); earlier and later versions stay. A day (≥ today) never filled or
  edited gets one unassigned copy of each plan task (×1, deleted templates skipped, the cleaning
  task without a room) on its first read: `POST /team/days/:date/open` (the board) or `GET /me/day`
  (today). Any admin edit marks the day filled, so a cleared day stays empty. Storage: migration 17
  `team_plans(from_date, template_ids JSON)`, `team_days_filled(date)` (days planned before it count
  as filled); pruned with the team history, keeping the version in effect.
  Board (issue 040): showing a day ≥ today calls `open` (`openDay` in `StockContext`; the answer
  shows when the day is still empty on screen; past days: no call). The Day column lists every job of
  the day in plan order (`dayEntries`: plan jobs keep the plan's order in the places they hold, others
  Day order): the open pool cards as before, then a grey card per member holding copies ("Room
  cleaning ×3 · Maria", ✓ n done, tooltip "Assigned to Maria"; not draggable, no stepper, no menu),
  so a fully assigned task keeps its place. The header says "Repeats on the next days" (ⓘ tooltip) on
  days ≥ today with tasks. A reorder within one list also updates `team.plans` on screen at once.
- Permission `team` is admin-only (not a staff permission).
- **Storage** (migration 11): `team_members`, `team_templates`, `team_day_tasks` (`pos` numbered per
  day; an `index` puts a task at that place among its owner's tasks: the member's list or the pool),
  `team_schedule` (hours 0 = the row is deleted). A member with any day task can't be removed
  (`'notEmpty'`); removing a member drops their schedule. Day tasks and schedule older than 400
  days are deleted with every change (`pruneTeamRows`, the same rule as `pruneTeam`).
- **Backups:** `StockData.team` is in the daily snapshot and in Backup (which downloads
  `GET /data?full=1`, never the polled `rawData`). A restored file **without
  `team`** (older backups) leaves the stored team as it is; with it, the team is replaced. `npm run
seed -- --force` replaces it with an empty team.
- **`GET /data`** sends `team` only to a session with the `team` permission (the admin); for other
  roles the key is absent. The polled answer is **windowed**: `team.days` only from
  `today − HISTORY_DAYS − 2` on (future days all; the date picker can't go older), `members`,
  `templates` and `schedule` in full (`snapshot({ teamFrom })`, SQL `date >= ?`). `?full=1` has
  every day. Optimistic edits only touch days inside the window.
- **`/me/day`** and done/undo never read the whole dataset: `db.team.member`, `memberDayTasks`
  (today) and `memberMonth` (done tasks + schedule of the month) feed `monthScore`; with today's
  tasks put into that month read, the same data feeds `dayScore`.

## Known weak spots

- A done General cleaning task's `lastCleaned` (issue 037) can vanish: once the task's cleaning
  exists, the room's older cleanings past `HISTORY_DAYS` are pruned (`pruneCleanings` keeps only the
  latest), and Undo doesn't bring them back.

Still open. Fix one only when a task touches it.

- **`StockContext`:** any change re-renders every page that uses `useStock()`.
