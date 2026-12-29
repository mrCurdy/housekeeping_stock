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
  - **Library tasks (#055):** `title`/`description` are the base, `titles?`/`descriptions?` the versions (migration 21). The editor sends `lang` on create (`createdTitles`) and edit (`retitleTemplate`); Save stores the shown text as that language's version (so it confirms an untranslated title). Emptying a description in a language also empties the base, unless another language's version equals it; a template with an empty base and no version shows no description on its day copies either (#195). Day copies show their template's versions (`localizeTeam`/`localizeTask`), else their own base copy. `titleMissing` marks Library and board cards for the admin. `/me/day` shows the member's `look.lang`. The built-in General cleaning keeps its '' base (app-translated, never marked); renaming it in a language stores only that version.
- **Room unit groups:** every unit has a `group` (missing or unknown = default group `units`, `unitGroupOf`). `unitGroupList` = stored groups + the default while a unit needs it; `normalizeStockData` stores it (migration 8 does the same for old DBs).
  - A group with units can't be deleted (`removeUnitGroupIn` → 'notEmpty', 409). One `pos` orders all units; groups have their own.
- **Pruning** (driver `prune`, on start and with every write, so also after Restore; a cheap date check makes it run about once a day, after that day's backup):
  - stock: records, departures and room counts before `keepFrom` = today − `HISTORY_DAYS` (30) − 2 are dropped; the day before it is written as one carried-over `m` per item (`pruneStock`). The Excel export starts at the oldest selectable day. Records, departures and counts can't be saved past `lastStockDate` (today + `DAYS_AHEAD` 7, + 2 slack; 400), and the export ignores later days already stored (#160).
  - checklist ticks and notes older than `CHECKLIST_DAYS` (30) (`pruneChecklist`); cleanings older than `HISTORY_DAYS` except each room's latest (`pruneCleanings`).
- **Tasks change from a day onwards** (the day shown on `/checklist`); earlier days keep their list, wording and ticks.
  - On day D when `added ≤ D < removed`. `earlier` holds old wordings, each used before its `until`.
  - Removing a task the day it was added deletes it; otherwise it gets `removed` and loses only its ticks from that day on. `pruneTasks` forgets history older than 30 days.
  - Groups and a task's group aren't per day. No/unknown group = `default`, or the first group once that is deleted (`groupOf`). Tasks without `added` show on every past day.
- **Task instructions** are plain text with lists nested by 2 spaces: `- item`, `1. item`, `- [ ] item` (`noteText.ts`).
  - A checklist line is ticked per day under `checks[date]['<taskId>#<key>']`; the key hashes the line's text (plus occurrence), so rewording clears the tick.
  - Line ticks don't tick the task; the row shows "1/3".
- **Removing things:**
  - group: drops its departures and multipliers (a restore also drops multipliers of unknown groups); item: drops its records and counts.
  - room (count location): its counts stay and still count (shown as "Removed rooms").
  - room unit: drops its statuses on every card; room status: its units reset to the first (the last can't be removed); room type: cleared on its cards; room card: drops its statuses, cleanings and notes (`rooms.ts`).

## Stock calculation

`dayFigures(item, date, prevTotal)` is the single source of the stock rules (`createStockMath`).

- **End-of-day total**, first match wins: `m` (typed on Stock); `roomSum()` (that day's room counts, removed rooms included); else `prevTotal + i - consumption`.
- **Consumption** = `mc` if set, else auto + `c`; auto = Σ groups `multipliers[g] × d`.
- A manual count `m` is the end-of-day figure: that day's income and consumption are ignored (confirmed by the user).
- Totals are never stored. `calculateTotal` replays from the latest count on or before the day (no count: from the earliest record). `series(item, toDate)` returns all days in one pass (Overview, Excel).
- Negative totals are shortages (`val-short`).
- Every sum is rounded to 6 decimals (`roundQty`), so decimal input gives decimal results (#183).

## Pages

**Header:** "Fomka" is plain text, not a link or button (#249). The cat button left of the language switch (every role) opens a window with one random cat, "Another cat", a spinner while it loads and a message with "Try again" when it fails (offline). The picture is from `https://cataas.com/cat`, **the app's only third-party request** (CSP `img-src`), asked for only when the window is open, without cookies or referrer (page URLs can hold the QR key `?key=`), with a new query each time; no app data is sent. On a phone the page's title takes the place of "Fomka" (the open room on Inspection, the location on Inventory count; long ones wrap to two smaller lines, and the header buttons are 32 px wide, the language button without its icon). The phone menu looks like the desktop card: it opens below the header, as tall as its links; the logo button, the dim area or a link closes it.

**Switching menu items (#152, also Back and links to another menu item):** the page starts at the top and is usable at once while its containers grow out of the old ones for 900 ms (`MORPH_MS` in `lib/morph.ts`, the one number to tune). Desktop: cards flow into the new cards in reading order; more cards divide one, fewer merge, joined by a soft gooey outline; old content shrinks away, new content grows in; title, tabs and filters travel. Phone: the first card becomes the new first card, the rest fades, no goo; into small tiles everything only fades. Another click mid-move starts from the shapes as they are; a resize or the sidebar ends the move. None on first load or with reduced motion. The tabs of a page switch the same way, but only their panel moves and the page keeps its scroll (`TabMorph`, #156).

**Inside a page (#156, `lib/flow.ts`):** after a filter, sort, search, add, remove, move or a fold, rows, cards and the blocks around them travel to their new places, new ones grow in, gone ones shrink away, an opened panel unrolls and a card's box flows to its new size, 650 ms (`CARD_MORPH_MS`). The mark of tabs and on/off buttons flows to the chosen one, 500 ms (`PILL_MS`). A dropped row glides from where it was let go; nothing moves under a drag. Only what is on screen moves, at most 80 pieces; everything is usable at once. Phones: no swing. Reduced motion: instant.

**Windows (#157, `lib/windowMorph.ts`):** a dialog, question, dropdown menu, topic sheet, photo viewer grow out of what was pressed and return into it, whatever closed them (a trigger that is gone or out of sight: they shrink in place); a menu item or dialog that opens another dialog flows into it. Toasts come out of the right edge and return into it, the others move up or down. Dialogs and sheets 550 ms (`WINDOW_MORPH_MS`), small things 420 ms (`POPOVER_MORPH_MS`). Usable at once. Phones: no goo, no swing. Reduced motion: instant. The popups of `<select>` and `<input type="date">` are the browser's own and don't move.

**Sideways (#158, `ui/PageTurn.tsx`):** another day, month (Schedule) or room (Counter) turns like a page, 750 ms (`TURN_MS`): later ones come from the right, earlier ones from the left, inside the cards, which lean aside with the soft outline; the date text turns too, what doesn't depend on the day stays. A click on the way goes on from there; usable at once, a typed figure is saved to its own day (#184). Strips that scroll sideways (tables, Overview, Schedule, many tabs) have soft edges where there is more, pinned names stay whole; the open tab glides into view. Phones: no goo, no swing. Reduced motion: instant.

**Opening and closing the menu (#171):** the menu card grows out of the menu button with a soft outline and returns into it, 600 ms (`MENU_MORPH_MS`); it stretches and swings a little, the links follow one after another. Desktop has the gooey outline and the page makes room meanwhile; phones have the springs without goo, and the dim area fades. A closed menu is out of reach at once, an open one usable at once; another click goes on from where the shape is. Nothing moves on a reload; reduced motion: instant. On opening, the card takes its box back at once when the move ends and the shape fades under it: a cross-fade of the two would let the dim area through for a moment (#251).

**Room cards (#153: Status chips, Inspection tiles, the General cleaning dialog):** the card grows out of the pressed tile or chip and returns into it on close, 650 ms (`CARD_MORPH_MS`). Another room: the open card flows into the new one; on desktop the new tile merges in and a drop goes back to the old tile. Desktop has the gooey outline, phones only size and position. The card is usable at once, another click starts from where the shape is. At the end of the growth the dialog takes its box back at once, not by a fade: two half-clear surfaces would blink darker over the dim backdrop (#254; windows the same). Reduced motion: instant.

**Game (`/game`):** the last menu item, for every role and member session (no permission), so it shows even when the admin has left a role no page. It is never the home page: `/` goes to the first other page, or says no pages are open. The page draws the pocket device (being built, `docs/plan-brickgame.md`): a 10 × 20 LCD with visible unlit segments, a side panel (score, record, next piece or lives, speed, level, sound and pause signs) and the keys (four arrows, Rotate, Start/Pause, Sound, On/Off, Reset). The device keeps its shape and takes the biggest size that fits the window, so the page doesn't scroll; touches on it don't pan, zoom, select or open a menu. On a phone held sideways (landscape, at most 500 px high) it is a 2 × 1 body: arrows left, screen over the service keys, Rotate right. A key acts as it goes down, several at once; a held arrow repeats (after 200 ms, then every 80 ms) until the finger lifts, slides off or the pointer is cancelled. The LCD has its own colours (`--lcd-bg`/`--lcd-on`/`--lcd-off`, dimmed in dark); the rest follows the theme. The device starts off (the panel's figures faint); On/Off switches it, Reset goes back to the menu, Start/Pause pauses and is the only way to resume. The menu: after a splash (the screen fills and clears) it shows the game's big letter over its looping demo; ← / → choose the game (wrapping), ↑ the speed 1–15, ↓ the level 1–15, Rotate the variant (its number is in the side panel), Start plays. Only finished games are listed. A game ends with a curtain (fills bottom up, clears), then the menu; the record is kept. The chosen game, each game's variant, speed and level are remembered on the device. With reduced motion there is no splash and no curtain (the last view stays for those 2 s) and the demo is a still frame; nothing blinks. The menu names the game in the side panel. A, Blocks: seven four-cell pieces fall, ← → move, ↓ one row faster, ↑ drops to the bottom (once per press, a held ↑ doesn't repeat), Rotate turns clockwise and shifts off a wall or neighbour if needed; a full row clears, 100/300/700/1500 points for 1–4 rows at once; the level starts the field with level − 1 garbage rows; the next piece is in the side panel; the game ends when a new piece has no room. It has no stages, so the speed stays as chosen. C, Race: two lanes between moving road edges, oncoming cars come down; ← / → change lane, ↑ or Rotate move the road a row at once (a held ↑ speeds up); a car gone off the bottom gives 100 points; hitting a car (ahead or by changing lane into it) costs a life and restarts the stage; 15 cars passed passes the stage; a higher level puts the cars closer together, always at least 9 rows apart so there is time to change lane. E, Snake: three cells long, starts near the bottom heading right; the arrows turn (never straight back), the arrow it is already heading to or Rotate goes one cell at once (a held arrow speeds up); food adds a cell and 100 points; the field's edge, an obstacle or itself (not the tail that is moving away) costs a life and restarts the stage; 15 cells long passes the stage; the level picks one of 15 obstacle maps (level 1 is empty). Keyboard: arrows, Space/Z Rotate, Enter/P Start/Pause, M sound, R Reset, O On/Off (by key position, so any layout); arrows and Space don't scroll; none of it with Ctrl/Meta/Alt or while a dialog, sheet, dropdown or the phone menu is open; a button or link with keyboard focus keeps Space and Enter. It pauses on a hidden tab, window blur, resize or rotation, a dialog or menu appearing, and the menu button. Sound is off by default and the Sound key's choice is remembered on the device; when on, it beeps for a move or turn that changes something (menu keys too), a cleared line or passed stage, a shot, food eaten or a car passed, a lost life and the end of a game. The audio context is made only by a button press (a lifted finger wakes it on iOS) and released when the page is left. Leaving the page ends the game; only the record and the settings stay (localStorage). Data polling and toasts don't touch it.

**Safe areas:** `index.html` has `viewport-fit=cover`, so `#root`, the fixed layers (phone menu, toasts, guide sheet, photo viewer) keep clear of notches and the home bar with `env(safe-area-inset-*)` (`p-safe` in `styles/index.css`).

### `/stock`

Three cards in `stockCards` order, then the legend.

The selected day (`DateContext`) rolls over when the local day changes (checked on focus and every minute): if it was today it follows to the new today, a picked day stays (clamped into the new range).

- Departures and Stock share a row on wide screens (1fr / 2fr) while adjacent; Overview takes a full row.
- With `setup` (admin) each card header has a grip (drag onto another card, or ↑/↓); the order is global (`PUT /stock-cards/order`). Hidden cards keep their place.
- Departures per group (⚙ opens items-per-departure).
- Items: Consumption / Income / Total for the day; × clears a manual value. Needs `daily` (default admin only); without it fields are disabled with no ×. Totals from room counts are blue with "2/3 rooms".
- Overview (`OverviewCard`):
  - a column per navigable day up to tomorrow (further only up to the selected day or the last future day with an entry); sideways scroll with pinned item names (`scrollbar-thick`; a vertical mouse wheel over the table glides it too, going to the page at either end, `lib/glide.ts`); the selected day is centred, its frame flows to the new column;
  - below `sm` the name column is always narrow (about 7rem, names wrap to 2 lines; a longer single word widens it, never breaks);
  - "—" on days without consumption, income or count;
  - an item's name opens one row per room with that day's count ("—" = not counted) and a "Removed rooms" row.

### `/counter`

- `/counter` shows all rooms (items × rooms + Sum); `/counter/:locationId` is one room's list (bookmarkable per floor); its name is the page title. Rooms are managed under "Manage rooms".
- Typing makes a draft (`useCountDrafts`, kept in `Counter`, survives room switches). Save/Enter → `setCount`, then focus moves to the next item. Row states: empty / draft / saving / saved / error. Unsaved drafts trigger `beforeunload`.
- Saving a room's last uncounted item plays the fireworks (`Salute`); re-saving doesn't.

### `/checklist`

- Same tasks every day, ticked per day (each day starts empty), tick time shown. Tasks with a description open accordion-style.
- Below: "Notes for the next shift": the previous day's note read-only above this day's `CommitTextarea`.
- Group cards ("Before 11", "Service"…), each with its own progress; one `default` group at first. The empty checklist shows one card with the empty state; roles without `tasks` don't see empty groups.
- With `tasks`:
  - "Add group" below the cards; ✎ in a header renames or deletes the group (confirmed; its tasks move to the group above; the only group can't be deleted); the header grip drags the card (or ↑/↓);
  - "New task" per card; each row has a grip: drag (mouse/touch, page scrolls near edges) also onto another group's card, or ↑/↓ (past a card edge = next group). Order and group are global (`PUT /tasks/order`).
  - ✎ opens `TaskEditor` in place: name, instructions, ↑/↓, remove, all from that day on. Saves only on Save, never on blur; when the selected day changes it starts again from that day's wording.
- `NoteEditor` (instructions): buttons for bullets, numbers, checklists, indent/outdent; Enter continues a list, Enter on an empty item ends it, Tab/Shift+Tab indent.
- Ticking a group's last task (not on opening/polling a finished day) plays fireworks spelling `settings.saluteText` (default "Tubli!"). Checklist lines in instructions don't count.

### `/rooms` "Room statuses"

`setup` only (others redirect to `/cleaning`). Two tabs: Status (`/rooms`, the default) and Inspection (`/rooms/inspection`), kept by the URL.

Status: one card per unit (name, group label) with a grid of chips, one per room that is not green for it (room number, tinted by its status; by number). A chip press stays on Status and opens that room's card (only the pressed unit's group is unfolded, again on every chip of another unit; the chip is ringed; another chip switches, × or the card's title closes; not remembered): with at least 696 px of content (`useSplit`, #170; the card is never under 448 px, #248) the units are on the left and the card on the right (sticky, scrolls on its own), narrower the card is above the units and scrolled into view. Green rooms and units without such rooms are hidden, unless "Show green" (in the filter row, off by default, remembered in `rooms.status`) is on: then every room is a chip; green ones rank last by status and don't count by number of rooms. Off, the opened card leaves out green units too.

- The status is changed in the room card; green removes the chip (with "Show green" off).
- Sort (remembered per device with the group, `rooms.status`): "By status" (default; red, then other colours, then yellow, within those the status list order) or "By number of rooms" (most first); ties in unit order.
- Group filter "All" or one unit group (shown with more than one). Nothing to list: "Nothing to fix" (+ Show all when a group is chosen).

Inspection: one card per room, by level then number (`sortByLevel`), full cards in as many columns as give each at least 448 px (#250; a unit's status select goes below its name when the longest word doesn't fit beside it). While a room card is open (from a tile; on Status after a chip press) the page title reads "<tab name>: <number>" ("Inspection: 302", "Status: 302") instead of "Room statuses".

- Desktop (from `lg`, 1024 px): always tiles, no View toggle (the stored Full / Compact applies below `lg`). Nothing is open at first.
- Tiles (#170): always 72 px, as many per row as fit, in a block per level (first character) with a small gap. "Needs attention first" sorts inside each block (the full cards list still sorts across levels). A tile's card opens on the right of the tiles when the content is at least 696 px wide (`useSplit`; the card at least 448 px; sticky, scrolls on its own, its tile highlighted; here and on Status its edges dissolve where there is more to scroll, `SidePanel` #173), else in the tile's place. × or the title (the number, a button) closes it; it closes when filters hide it, a re-sort keeps it.
- Tiles travel to their new places after opening, closing, sorting, filtering, searching and resizing; new ones grow in, gone ones shrink (`lib/reflow.ts`; also the unit cards on Status and the General cleaning tiles).

- Search (when rooms exist, not remembered; on the Inspection tab row, on `/cleaning` beside the filters; stacked on phones): room numbers only, from the first digit (`3` → 301, 315, not 103), any case, numeric keypad on phones; ignores the level filter while typed; sort and hide-green still apply.
- Filter bar (remembered per device): "All" or one level (first characters of room numbers); sort toggle "Needs attention first" (red, yellow, extra colours, green; again = level order); "Hide all-green rooms" (unit statuses only); "Show green" (offered only above the full cards list, so not on desktop or in compact view; on by default; off leaves green units, and groups with only those, out of the cards of the full view; a room opened from a tile always lists every unit; the rooms listed don't change). No match: "No rooms match" + Show all (clears search, level, hide-green; keeps sort).
- View toggle Full / Compact (remembered; phones start compact): compact = square tiles (number, type, wrench), styled and sized like Cleaning's: border, fill and wrench in the worst status colour, neutral without units. One card open at a time, not remembered.
- Card: number, type, its note (saved on blur), each master unit (by group, small group headings when several) with its status tinted, note, who and when of the last change. With several groups a heading folds or unfolds its units (folded: "name · unit count"); all open by default, not remembered.
- Changing a status opens `WhoDialog` (name required, optional note); Cancel sends nothing. ✎ edits number and type or deletes the card (confirmed); a duplicate number shows an error.
- Rooms are added only in Settings. No units: a notice (admin: "Open Settings" link). No rooms: empty state pointing to Settings.

### `/cleaning` "General cleaning"

`cleaning` permission (admin, housekeeper incl. QR; not reception).

- The same 72 px tiles in a block per level as Inspection (#170), no Full/Compact. A tile: room number and a broom with the days since the latest cleaning (0 = today, from the real today, not the date switcher), green/yellow/red by the thresholds; never cleaned = red "—". Accessible name in words (`cleaningText`).
- Search as on `/rooms`; level buttons and "Dirty first" (inside each level: most days first, never cleaned on top), both remembered per device. No match: "No rooms match" + Show all (keeps Dirty first).
- A tile opens `CleaningDialog`: room, latest cleaning ("Cleaned 12 days ago · Anna" / "No general cleaning yet"), the last 10 cleanings, required "Your name" (prefilled from `localStorage['rooms.who']`), optional "Note" (≤ 500) with "Add note", and Cancel / Choose date / Cleaned today.
  - Cleaned today: `POST /rooms/:id/cleanings` (today, plus the note), then fireworks.
  - Admin (`setup`), when there is history: "Clear history" (confirmed) → `DELETE /rooms/:id/cleanings` removes all the room's cleanings (it reads never cleaned); notes, the card and done tasks stay; the dialog stays open.
  - Choose date: date field (yesterday preset, `max` today), Back / Mark cleaned; fireworks only if today; an earlier day goes behind any later cleaning. Back keeps the note; Cancel/Back send nothing.
- Notes: saved with a cleaning (its day) or alone via "Add note" (`POST /rooms/:id/notes`, today, needs name + text, no fireworks, "Note saved" toast, dialog stays). "Notes" lists the room's notes newest first ("date · who", text). Kept forever, in backups, deleted with the room card. Admin (`setup`) has ✎ (edit in place; saving blank deletes) and 🗑 (confirmed); the housekeeper only reads.
- No rooms: admin gets "Open Settings", housekeeper "Ask the admin to set this up."

### `/my-day` "My day"

Member sessions only (personal PIN; NAV `needsMember`, first in NAV = their home; shared housekeeper PIN, QR and other roles have no entry and redirect). Phone first. Rules: see Team. The member's "today" is the server's (`TZ`, Docker default Europe/Tallinn; `/api/health` shows `timeZone`).

- Layout: greeting and date (the header heading has two lines, #255: the greeting by the hour, 5–11 morning, 12–17 afternoon, else evening, then the member's name; each truncates); score strip (month points and ⭐, today's `LevelBadge`, "Today: 47 %", "next level at 85 %"); today's scale (a card stuck under the top bar, the page gradient filling its rounded top corners (`stuck-corners`); its fill is `success` at every percent, #253); the member's task cards with a big Done (done = tinted, ✓, Undo). No tasks: "No tasks for you today yet".
- Identical copies (see Team) are one card ("35 min each", "1/12 done" + bar): Done ticks the next open copy, Undo the latest ticked, each its own request and effects.
- Order (`myDayGroups`): open groups in plan order, then done by `doneAt`; the card slides after ~300 ms (`useFlip`).
- Data: Done/Undo shows at once (`dayProgress`), `PUT /me/tasks/:id/done`; failure → toast + reload. Refreshed every 15 s and on focus (`useMyDay`).
- Game layer: timings in `pages/myday/motionTiming.ts`, all `motion-safe:`: count-up points, gliding scale, "+35" float, star flight for ⭐ tasks, level-up badge flight (`aria-live`), `Salute` fireworks on the Done that finishes the day (member's text/colours, else `settings.saluteText`/"Tubli!" and theme; none if off). Undo is plain. `prefers-reduced-motion`: no animations.
- **My colours and language:** palette (Aurora · Lagoon · Graphite), theme (light · dark) and language are picked only in the top bar and go to `PUT /me/look` (failure → toast, old look back). A member's look (from `/auth/me`) wins over the device's `localStorage` while logged in (`ThemeContext`, `I18nContext` `bindMember`). One design, Aurora (#150): themes light (default) and dark, both toggles always shown; no `system` setting. A palette changes only the gradient behind the pages and the accent (Aurora lilac → peach + lime, Lagoon sky → mint + teal, Graphite grey + sand); in dark (cards near black, light main button) Aurora is plum → warm brown + lime, Lagoon deep blue → sea + teal, Graphite near black + sand (#151). Removed stored values (old palettes, `aurora`/`system` themes) mean light Aurora. Everywhere: rounder corners, pill buttons, single-line fields and tabs, and the Plus Jakarta Sans font (Manrope for Cyrillic), a slate (not orange) untranslated colour, and a menu that ends with its links, rounded on the right. Other roles keep per-device choices. Stored as `team_members.look` (migration 14), defaults not stored.
- **Done / ok colour** (`--success` / `--success-soft`, #246; light · dark): Aurora jade `#2e7254`/`#d9f5e6` · `#79cca4`/`#1a3428`, Lagoon leaf `#2f7346`/`#d8f6de` · `#6acc8e`/`#1b3422`, Graphite eucalyptus `#356c5c`/`#dcf2ea` · `#8fcdb9`/`#1c332c`. Room status colours (`--status-*`, data the user picks) don't change with the palette.
- General cleaning task: see Team → General cleaning task.

### `/team` "Dispatcher"

Admin only (`team`). Tabs Plan · Schedule · Profiles in the URL (`/team`, `/team/schedule`, `/team/profiles`). Rules: see Team.

**Plan** (`PlanBoard.tsx`): the selected day in columns Library · Day · Team members (desktop 1 · 1 · 1.4, each scrolls; phones stack). It uses the whole window width (no 1280 px cap, only `/team` in `AppShell`); library titles wrap to 2 lines. Dragging a card near a column's top/bottom edge (48 px) scrolls that column, near the window's edge the page (faster closer to the edge; stops on drop).

- **Library** (`Library.tsx`, `TemplateDialog.tsx`): search (`lib/search.ts`; no drag-reorder while searching); ✎ Edit, Delete (day copies stay), "+" or a drag adds a copy to the Day. Dialog: title, description, minutes (1–600), points (0–10000; "Use suggested"), special, "One per card", colour (`ColorSwatches`: the `ROOM_COLORS` palette or none; #053, migration 19; the library card and every Day/member card of the task show it as a left stripe + soft tint, read live from the template, not on My day). `everyDays?` (1–365, migration 23; #068, UI #069) = tracked "last done" (dialog Switch "Show when it was last done" + "every N days", default 7, off clears it; the `LastDone` badge (`DaysSince` with a History icon, real today, "Done 5 days ago · Maria" / "Never done") on the library card and Day/member cards, not on My day): `lastDone` finds the latest done day copy of the template, `lastDoneLevel` colours it (green ≤ N, yellow N+1, red later or never). Reorder by drag → `PUT /team/templates/order`. Adding waits for the server. A day task dropped on the Library leaves the day (#075): its open copies only (a done one stays), several → the "Remove all" confirm.
- **Day** (`DayColumn.tsx`): unassigned tasks. A group card of identical copies has a stepper (no ×n badge, the input shows the count; it sits on the card's own bottom row, right-aligned, wrapping to its own right-aligned row when tight) (`TaskGroupCard.tsx`): + adds a copy, − removes the last (stops at 1; ⋮ "Remove from day" removes the task), typing 1–50 adds (`POST`s of ≤ 20) or removes the difference; a drag moves the whole card (every open copy). A "→" right of the + (#077; alone on a card without one; hidden without member tabs) assigns one copy last to the open member tab ("Assign to Name"; the open tab is owned by `Board`). Header is two rows (#071): "Day" + "Apply for tomorrow" / "Templates" + "Save as template", labels truncate, never a third row. Header button "Apply for tomorrow" (hidden for a day before today, disabled when the day is empty): `copyDayToNext` → `POST /team/days/:date/copy-to-next`, all tasks copied unassigned to the next day; if it already has tasks a confirm first (its open tasks are replaced, done ones stay), then a toast "Copied N tasks to tomorrow". Day templates (#066, same hidden-for-past rule): header "Save as template" (disabled on an empty day; `DayTemplateDialog` Name field, a taken name shows under it); when the day has a chosen template and differs from it (#079, `dayMatchesTemplate`: any field or order) the dialog says so and offers "Update ‘Name’" (`fromDate`, no confirm) or "Save as new" (the name field) and a "Templates" `Dropdown` (chosen one ✓, "No templates yet"); picking one asks first if the day has open tasks, then `applyDayTemplate` + toast "‘Name’: N tasks planned". The footer shows "Template: Name" + Edit (rename; "Update from this day", confirmed → `fromDate`) and Delete (confirmed, danger) while `dayTemplateOf[date]` is set (also on past days). Footer: "Left: …" (minutes still unassigned in Day) and "Whole day: … planned". Fully assigned jobs stay as a grey card per member (with the member's board colour as a left stripe, #054). Order: Day order (`dayEntries`).
- **Team members** (`MemberTabs.tsx`, `MemberPanel.tsx`): a tab per non-archived member scheduled that day, plus anyone with tasks ("Not scheduled"; an archived member's takes no new task: no "→", "+" or drop, only giving back); label "6 h 50 min / 8 h" (red when over; the member's board colour, #054, as a dot before the name and a soft tint on the open tab), a drop target (hover ~600 ms opens it). Panel: `LevelBadge`, load bar, "Overloaded" (allowed), "Done N %", tasks. Group cards: a drag takes every open copy (done ones stay); Assign, Unassign, Remove take one copy, the menu has the "all" versions. The stepper (`planStepper`) uses the Day as the pool: + takes an open unassigned copy or creates one, − sends the last open copy back (never below max(1, done)).
- **Copy / move** (`Board.tsx`, HTML5 DnD): a library card dropped on Day, a panel or a tab → a copy (`POST /team/days/:date/tasks`, waits for the id); a day task (`application/x-team-task`) dropped on another column → assign/move/unassign (`PATCH … { memberId, index }`, at once; on a card = before it, on the column = last, `placeDayTask`).
- **Task card** (`TaskCard.tsx`): no done tick (Done is only on My day), ⋮ menu (Assign to, Unassign, Add another, Remove from day; Day groups also the "all" versions, confirmed).

**Schedule** (`Schedule.tsx`, `ScheduleCell.tsx`): a month, a row per member. Empty = off; click gives 8 h, a filled day opens an hours field (step 0.25): Enter/leave saves, Escape cancels, 0 or empty = off, outside 0–24 → toast; `PUT /team/schedule/:memberId/:date { hours }`, at once. Per row: month hours and "Fill Mon–Fri with 8 h" (confirmed).

**Profiles** (`Profiles.tsx`): members in order (grip: `PUT /team/members/order`), rename in place; per member Change PIN (`PUT /team/members/:id/pin`; devices log out), Archive/Unarchive, Fireworks ✨ (text ≤ 12, `SALUTE_PALETTES`, on/off, Preview; `PATCH { salute }`; `team_members.salute`, never empty text/Theme/on), Board colour (#054: `ColorSwatches` dialog, saved at once via `PATCH { color }`, null = none; `team_members.color`, migration 20; admin only, never in `/me`), Delete (task history → 409 "Archive the profile instead"). Add member (name + 4-digit PIN; a taken PIN → 400 `details.pinTakenBy`). Adding, new PIN, delete wait for the server.

### `/settings`

Admin only (`pins`; others redirect home, but no role redirect happens until a `/data` load has succeeded; `/` shows the load error meanwhile). Cards that read the dataset (all but PINs and QR) appear only after a successful `/data` load (spinner, or the load error with Try again, before), so defaults are never saved over stored values.

- PINs of admin, housekeeper, reception (typed twice; another role's PIN → "Another role already has this PIN").
- **Sessions** (PIN, member and QR alike) end on logout or a year after login: the server deletes an older one and answers 401. A logout the server didn't do (offline, 5xx) keeps the app logged in and shows a "Not logged out" toast. Without a session the server reads a JSON body of at most 10 kB (more is left unparsed → 401; 413 on the login routes); with one, 20 MB (restore, photo upload). The QR code itself never expires; scanning it again logs the phone back in. Every `/api` JSON answer is `Cache-Control: no-store` (guide images stay cached). A session that ends closes an open confirm dialog as "no".
- **CSRF** (`middleware/jsonPost.ts`, #131): every `POST /api/*`, bodyless ones too, must be `Content-Type: application/json`, else 415 and nothing changes (a form on another port of the host can't send it). PUT/PATCH/DELETE need a preflight cross-origin, so they aren't checked. `lib/api.ts` sends it on every non-GET; a tab left open across that update sees "reload the page" on logout, new QR code and copy-to-next.
- **Roles** (`RolesCard`): what housekeeper and reception may do (daily stock, checklist, inventory count, general cleaning, guides), a checkbox each, saved at once (`PATCH /settings { rolePermissions }`), Reset to defaults. NAV, redirects and server guards follow it.
- **Housekeeper QR**: Make (shown once, Print, Download PNG), Make a new one (confirmed, revokes the old), Revoke. Encodes `${origin}/?key=<token>` (old `/counter?key=` codes still work). Scanning logs the phone in as the housekeeper (Roles apply, any day selectable). A code made long ago must keep working after an update: don't change the link format, `POST /auth/link`, token hashing or stored `qr_links` rows, add no expiry, and force no port, host or HTTPS (it may point at a LAN `http://host:3000`). Revoking/remaking logs those phones out; changing the housekeeper PIN does not.
- **Data and backups** (`DataCard`; housekeeper and reception have no Excel/Backup):
  - Excel (from the oldest selectable day): "Stock" sheet (a row per day, Consumption/Income/Stock per item), "Departures" sheet when groups exist (both only with items and days with data; Stock starts from what was there before the first day, e.g. the carried-over count, and then today is always exported), "Cleanings" sheet when rooms exist (a row per room by level: number, type, last cleaning, days ago, who, earlier dates; never = "never"). "No data" only with neither items nor rooms.
  - Backup: JSON download (`GET /data?full=1`, all team history; failure → toast) of everything; refused ("No data to back up yet") only when `hasData` is false.
  - Restore (`restore`): validates with `backupSchema`, asks confirmation (file's items, groups, count locations, rooms with cleanings; counts of 0 left out; guide photos added after the backup will be deleted), saves the current data to `backups/pre-restore-YYYY-MM-DD-<time>.json` (kept `BACKUP_DAYS`, not deleted when 0; if it can't be written the restore is refused), then replaces everything (#181). A request date must exist in the calendar; a restore drops counts, records and departures dated otherwise (#159). A damaged entry (a cleaning, room, note, team date, day template mark…), damaged role permissions or team levels (admin-only permissions and old role names are just dropped) or a section of the wrong type refuses the whole file and nothing changes; only an absent section loads empty, and bad team/guide list entries or unknown stock cards are dropped alone (#178). A file that lists an id or a room number twice is refused too (#179).
- Fireworks text (≤ 12 characters, blank = "Tubli!") with Preview; saved for everyone (`PATCH /settings`, `setup`).
- **Team levels** (`TeamLevelsCard`, `team`): "Silver brush from (%)" and "Golden brush from (%)" (1–100, silver < gold, checked before saving) → `PATCH /settings { teamLevels }` (server 400 on silver ≥ gold; equal to defaults 60/85 = not stored). Used by My day (`GET /me/day` `levels`) and the board badges.
- **Room cards** (`RoomSetupCard`, `setup`):
  - "Add room" dialog (number, type, note); "Rooms" list in level order (✎ same dialog, `PATCH` of changed fields, a taken number refused before sending; 🗑 deletes the card with statuses and cleanings, counts stay);
  - the master layout: unit groups (add, rename, drag/↑↓ reorder; can't delete one with units), units (rename, drag/↑↓ reorder and move between groups, "Add unit" per group, remove confirmed), statuses (name + colour; remove confirmed: units go to the first; the last can't go), room types (remove confirmed);
  - cleaning thresholds: green up to N days, yellow up to M, red above (0 ≤ green < yellow, checked before saving).

## Team

Personal profiles, a task game, a planning board, a schedule. Code: `shared/src/team.ts`, `db/sqlite/team.ts` (`Db.team`), `/team/*` routes.

```ts
TeamData {
  members: { id, name, archived?: true, salute?, look?: { palette?, theme?, lang? } }[]  // array order = display order; look never aurora/light
  templates: { id, title, description, minutes, points, special?: true, single?: true, kind?: 'cleaning', color?: RoomColor, guideTopicId?: string }[]  // the task library (day copies don't carry color)
  days: { [YYYY-MM-DD]: TeamDayTask[] }                    // copies of templates; empty day not stored
  schedule: { [memberId]: { [YYYY-MM-DD]: hours } }        // missing = off
}
TeamDayTask = template fields + { templateId?, memberId? (missing = day pool), doneAt? (ISO time), roomId? (cleaning only) }
```

- Day tasks are copies: editing the library never rewrites history. Kept `TEAM_HISTORY_DAYS` = 400 days (`pruneTeam`, `pruneTeamRows`).
- **Points:** suggested 1 per minute, special (⭐) +50 % rounded (`suggestPoints`); the admin may override.
- **Day progress** (`dayProgress`): percent by minutes, points and stars of done tasks; `allDone` needs at least one task.
- **Load** (`memberLoad`): planned minutes vs scheduled hours; over is allowed (red).
- **Daily level** (`dayScore`, `levelFor`): ratio = points of the member's done tasks that day ÷ possible (that day's scheduled minutes at 1 pt/min; no hours → points of their tasks that day), capped at 1, 0 when nothing is possible. Everyone starts each day at Bronze; silver ≥ 60 %, gold ≥ 85 % (`settings.teamLevels`; `teamLevels(settings)` falls back to `DEFAULT_TEAM_LEVELS` unless 1 ≤ silver < gold ≤ 100; a backup with invalid ones drops them). No month level.
- **Month score** (`monthScore`): points and ⭐ of the member's done tasks this month (days ≤ today); resets on the 1st.
- `normalizeTeam` keeps only real values: no empty days, no 0/invalid hours, no `archived: false`, `special: false`, `single: false`; `kind`/`roomId` only on cleaning tasks; exactly one built-in cleaning template (`withCleaningTemplate`).
- **Card time**: clicking "30 min" on any board card edits it (1–600, Enter/blur saves, Esc cancels): every copy on the card (done ones too) gets the minutes and `points = max(1, round(points × new / old))` (`scalePoints`), that day only; the library task is unchanged. `PATCH /team/days/:date/tasks/minutes`.
- **Identical copies** (same template, title, minutes, points, ⭐) are shown as one card with a count and stepper (`groupDayTasks` Day, `groupMemberTasks` member panel and My day, done and open together); display only. **One per card** (`single`, migration 15) copies are never grouped.
- **General cleaning task:** one built-in template `tpl-general-cleaning` (`kind: 'cleaning'`, title '' = shown translated until renamed, 60 min, 60 points, always `single`), first in the library (migration 16). Title, description, minutes, points editable; `DELETE` → 409; `single` can't be turned off.
  - Day copies carry `kind`; the admin sets the room (`PATCH …/tasks/:id { roomId }`): a room once per day → 409; on an ordinary task → 400; while done → 409; a removed room reads as none (no FK).
  - Done without a room → 409 "Room not chosen yet". Done records a general cleaning of that room in the same transaction (date = task's day, by = member's name else 'Admin', at = `doneAt`); Undo deletes exactly that one (room + date + `at`).
  - `/me/day` gives each cleaning task with a room `room: { id, number, type?, lastCleaned?, notes }` (latest cleaning other than its own, last 20 notes); `POST /me/tasks/:id/note` adds a room note once done. A DB with only the built-in counts as empty.
  - Board card: room field ("Choose a room" / "Room 305" + days-since badge; done = read-only), picker disables rooms already on a cleaning card that day. Library card first with 🧹, no delete (library task delete is a trash in the task editor, #074).
  - My day: "Room 305" + badge; no room → "Room not chosen yet" (removed → "Room removed — ask the admin"), Done disabled; Done opens the notes window (room notes, a note ≤ 500); a refused Done closes it.
- **No daily plan** (#048): a new day starts empty on the board and in My day; nothing is copied from other days. Old backups' `plans`/`daysFilled` are ignored (migration 18 dropped `team_plans`, `team_days_filled`).
- Permission `team` is admin-only.
- **Storage** (migration 11): `team_members`, `team_templates`, `team_day_tasks` (`pos` per day), `team_schedule` (hours 0 = row deleted); #065 (migration 22): `team_day_templates` (`TeamData.dayTemplates`: `{ id, name, tasks }`, tasks without id/member/done/room as JSON, creation order) and `team_day_template_of` (`TeamData.dayTemplateOf`: date → template; pruned with the days; `normalizeTeam` drops pointers to missing templates; both omitted when empty, old backups load as none). A member with any day task can't be removed (`'notEmpty'`); removing one drops their schedule.
- **Backups:** `StockData.team` is in the daily snapshot and Backup (`GET /data?full=1`). A restore without `team` keeps the stored team; with it, replaces it (members it brings in as archived lose their sessions, not their PIN). `seed -- --force` empties it.
- **`GET /data`** sends `team` only to admin. The polled answer is windowed: `team.days` from `today − HISTORY_DAYS − 2` on (future all), the rest in full (`snapshot({ teamFrom })`); `?full=1` has every day; optimistic edits only touch days in the window.
- **`/me/day`** and done/undo never read the whole dataset: `db.team.member`, `memberDayTasks`, `memberMonth` feed `monthScore` and `dayScore`.
- **Stale lazy page** (dev HMR, new deploy): the failed `import()` reloads the tab once (sessionStorage guard, 10 s); a second failure or any route error shows `RouteError` inside the layout with a Reload button.

## Guides

Job guides the staff read on phones: a guide has topics, a topic is mostly a photo album with a description and an optional checklist. A library task can link one topic. Code: `shared/src/guides.ts` (+ test), types in `shared/src/types.ts`, zod bodies in `shared/src/schemas.ts`, storage in `db/sqlite/guides.ts`, API in `routes/guides.ts`. (Still to build from `docs/plan-guides.md`: the guide picker on a library task and the guide button on My day.)

```ts
GuideData (GET /guides; never in StockData or the polled /data)
  guides:  { id, title, titles?, pos }[]                               // order by pos
  topics:  { id, guideId, title, titles?, text, texts?, photos: GuidePhoto[], checklist?: GuidePoint[], revisedAt, pos }[]
GuidePhoto:   { imageId, caption, captions?, w, h, tone?: 'do' | 'dont' }   // tone = ✅ / ❌ badge
GuidePoint:   { id, text, texts? }
GuideMark:    'unread' | 'read' | 'updated'
```

- **Languages:** titles, topic text, captions and checklist points have per-language versions (`titles`, `texts`, `captions`, like `LocalizedNames`); a missing version shows the base (`localizeGuides`). A text first written in one language fills the empty base too; an existing base is not replaced.
- **Read marks** (`guideMark(revisedAt, readAt?)`): never read → `unread`; read at or after `revisedAt` (equal times too) → `read`; read before → `updated`. Saving a topic's content sets `revisedAt`, except with "Small fix – don't mark as updated" (`minor`); reordering or renaming a guide doesn't.
- `normalizeGuides` keeps only real content: drops photos without an `imageId`, empty checklist points, topics of missing guides and an empty checklist (order kept; the server orders by `pos`). `topicImageIds` lists the images in use for orphan cleanup.
- **Permissions:** `guides` is a staff permission (housekeeper on by default, reception off); `guidesEdit` is admin-only.
- **Storage** (migration 24, `db/sqlite/guides.ts`): `guides` (`id, title, titles, pos`), `guide_topics` (`guide_id`, title/text + versions, `photos` JSON with captions/tone, `checklist` JSON, `revised_at`, `pos` per guide), `guide_images` (`mime, w, h, data` and `thumb` BLOBs, never in backups), `guide_reads` (`member_id, topic_id, read_at`, PK both), `team_templates.guide_topic_id`. Saving a topic sets `revised_at` unless `minor`; dropping photos or a guide/topic deletes the dropped images no topic uses in the same transaction (a never-attached upload only after an hour, so a save in between keeps it, #177); deleting a guide/topic leaves template links (readers treat them as no link). Removing (or a restore dropping) a member drops their reads.
- **API** (`routes/guides.ts`): `GET /guides` returns the guide text (`allow('guides')`; admin always has it, so `guidesEdit` too). Edits (`allow('guidesEdit')`) are `POST/PATCH/DELETE /guides/:id`, `PUT /guides/order`, `POST /guides/:id/topics`, `PATCH/DELETE /guide-topics/:id`, `PUT /guides/:id/topics/order`. `POST /guide-images { full, thumb, w, h }` takes base64 JPEG/PNG/WebP (same format, magic-byte checked, full ≤ 8 MB) → `{ id, w, h }`; `GET /guide-images/:id?size=thumb` serves the bytes with `Cache-Control: private, max-age=31536000, immutable` (ids never reused).
- **Links and read marks:** `TaskTemplate.guideTopicId` (`POST`/`PATCH /team/templates`, string or `null` to clear; unknown topic → 404). `/me/day` and `PUT /me/tasks/:id/done` carry `guide: { topicId, mark }` on tasks whose template links an existing topic (`guideMark` with the member's read); a removed topic = no `guide`. Read marks: `GET /me/guide-reads` → `{ [topicId]: readAt }`, `PUT /me/guide-reads/:topicId` → `{ topicId, readAt }` (server time), both need a member session and `guides`, stored per member (shared/QR sessions keep theirs in `localStorage` on the device).
- **Client foundation** (`context/GuidesContext.tsx`, `lib/images.ts`, `components/ui/PhotoViewer.tsx`): guides are loaded lazily, and fetched again every time a guide page or the topic sheet opens, showing the cached ones meanwhile (`useGuides()` / `useGuideReads()` → `ensureLoaded()`: `GET /guides` + `/me/guide-reads`), never in `StockData`; `data` shows the UI language (`localizeGuides`), `rawData` keeps every version. Edits are optimistic (one request; failure → toast + reload); read marks go to the server for members and `localStorage['fomka.guideReads']` for shared sessions. `prepareImage(file)` resizes in the browser (EXIF rotation, ≤ 2560 px JPEG 0.85 + 480 px thumb 0.8; `guideImageUrl` builds the image URLs). `PhotoViewer` is a full-screen pointer-only overlay (swipe, pinch 1–4×, double-tap 1× ↔ 2.5× at the tap point, pan, swipe down to close at 1×, tap toggles top bar/caption, thumb until full loads, neighbour preload, arrows/Esc, one history entry so Back closes it).
- **Reader** (`pages/Guides.tsx`, `pages/guides/TopicSheet.tsx`, `TopicSheetHost` in `AppShell`): `/guides` lists the guides, each with its worst mark (updated, then unread, else read); `/guides/:guideId` lists the topics in order with their mark ("Read" grey, "Updated" attention colour, "Unread"). A tap opens the topic sheet on `?topic=<id>` (over any page; My day keeps its scroll): the text, the numbered photo album (a tap opens `PhotoViewer`), then the checklist as read-only circles. Closing it by Back, Esc or the phone's back gesture (the param goes) marks the topic read once, on unmount: the server for a member, this device's localStorage for a shared session. A topic that is gone → "This topic was removed" + Back. Until the guides have loaded the sheet shows a spinner, or the load error if that failed, never the "removed" message (`GuidesApi.loaded`).
- **Admin editor** (`guidesEdit`; housekeeper and reception only read): on `/guides` add, rename (in place), reorder (grip, ↑/↓) and delete (confirmed, takes its topics) guides; in a guide add ("New topic" opens the editor), reorder, ✎ edit and delete (confirmed) topics. `TopicEditor` (a wide dialog): title and text save on blur or Enter; the photo album takes several files at once (dropped or picked): each is resized, both sizes sent, then added to the album, one after another, a failed one stays listed with "upload failed" until dismissed (no byte progress: the request is a single JSON post); captions save on blur (captions and points, like titles and text, change the UI language's version; the base is only filled when empty); ✅ / ❌ / none per photo; photos reorder by grip; delete photo confirmed. Checklist: "Add checklist", then points by a form; points edit in place, reorder, delete. "Small fix – don't mark as updated" sends `minor` with every save made while it is ticked. "Preview as phone" opens the topic sheet with no read mark. Delete topic (confirmed) closes the dialog.
- **Backups:** `snapshot({ guides: true })`, the daily snapshot, `GET /data?full=1` for roles with `guides`) carry guide text as an optional `guides` key; old backups without it load, and a restore without it keeps the stored guides. Photo bytes stay in the DB file only.

## Known weak spots

- The wrong-PIN limit (10 per 15 min) is per client address, with no global cap. `TRUST_PROXY_HOPS` must match the proxies in front (0 = none; the npm overlay sets 1): too low and everyone shares one limit, too high and `X-Forwarded-For` bypasses it.
- A done General cleaning task's `lastCleaned` can vanish: once the task's cleaning exists, the room's older cleanings past `HISTORY_DAYS` are pruned (`pruneCleanings` keeps only the latest), and Undo doesn't bring them back. The admin's "Clear history" removes it too.
- **`StockContext`:** any change re-renders every page that uses `useStock()`.
- The admin's tick on a cleaning card without a room isn't disabled (409 toast "Room not chosen yet").
- A failed save reloads the dataset and loses unsaved typing.
- The whole `/data` is polled every 15 s (no live updates, issue 015). The poll and the focus refresh are skipped while a change is pending or text is being typed (text inputs and textareas; a focused checkbox, radio or file input doesn't count, #200). Until a first load has succeeded, an answer discarded because of a change is asked for again as soon as nothing is pending, and `/` shows a spinner (#245).
- Edit forms (task, task group, room card, library task, day template, fireworks) keep the values they opened with: Save sends only what the user changed from them (nothing changed = no request), so another device's change isn't written back; a changed field still wins (#199).
- `GET /data` isn't filtered by permission: every login receives stock, counts, checklist, rooms, cleanings and notes; only `team` (admin) and guide text are held back. Hiding the rest is the UI's job.
- Only the PIN login and the QR link are rate limited.
- A daily snapshot that can't be written only logs a warning; changes and pruning go on. The prune at server start runs before that day's snapshot.
- `GET /health` doesn't touch the database, so a database failing after start isn't noticed (nor rolled back by `deploy.sh`). In Docker it reports `commit: "unknown"`.
- A change from another device animates on every open screen, also while someone is about to tap.
- A guide edit that fails while another one is still being sent can stay on screen until the next reload.
- `npm audit` reports 3 findings in the `exceljs` chain (`unzipper`, `uuid`); the offered fix is a breaking downgrade, and the app only writes Excel files.
