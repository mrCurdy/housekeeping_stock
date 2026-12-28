# Issues

Bugs, small features and changes, one file each in `docs/issues/NNN-slug.md` (from
`issues/_TEMPLATE.md`). Logged and dispatched with the `report-issue` skill, fixed one per fresh
agent with the `fix-issue` skill. Next ID = highest ID in all tables + 1, three digits; fixed issues are cleared from time to time
(git keeps them), so never go below **059**.

Status: `open` → `in-progress` → `fixed` (row moves to Closed) or `wontfix`.

## Open

| ID  | Title                                                             | Type    | Sev | Area        | Status | Depends on |
| --- | ----------------------------------------------------------------- | ------- | --- | ----------- | ------ | ---------- |
| 119 | deploy.sh checks the wrong variables for default PINs             | bug     | P2  | ops         | open   | –          |
| 120 | NPM overlay leaves :3000 open to the LAN with a trusted proxy hop | bug     | P2  | ops         | open   | 117        |
| 124 | Warn the admin in the app while default PINs are in use           | feature | P2  | auth · ui   | open   | –          |
| 131 | A same-host form post is accepted with the session cookie         | bug     | P2  | server · ui | open   | –          |
| 133 | Dev server serves JSON snapshots of a data folder inside server/  | bug     | P2  | ops · ui    | open   | –          |
| 154 | The browser bar colour stays lilac in every palette and in dark   | bug     | P2  | ui          | open   | 150, 151   |
| 176 | Flaky test: Stock overview mouse wheel fails under load           | bug     | P2  | ui          | open   | –          |
| 177 | A just-uploaded guide photo is deleted by another photo save      | bug     | P2  | db · server | open   | –          |
| 182 | Settings equal to the defaults are stored                         | bug     | P2  | server · db | open   | –          |
| 183 | Decimal quantities show as 10.100000000000001                     | bug     | P2  | shared      | open   | –          |
| 185 | Stock card does not mark a negative total as a shortage           | bug     | P2  | ui          | open   | –          |
| 186 | Enter on an empty last row plays the fireworks                    | bug     | P2  | ui          | open   | –          |
| 190 | A photo opened in "Preview as phone" stays behind the editor      | bug     | P2  | ui          | open   | –          |
| 191 | With `npm run dev` the photo viewer closes at once                | bug     | P2  | ui          | open   | –          |

## Roadmap (next stage)

Logged for the stage after "Team"; not dispatched with the current batch.

| ID  | Title                                   | Type    | Sev | Area        | Status | Depends on    |
| --- | --------------------------------------- | ------- | --- | ----------- | ------ | ------------- |
| 015 | Live progress on the admin's Team board | feature | P2  | server · ui | open   | 008, 010, 011 |

## Closed

| ID  | Title                                                        | Type    | Status | Manual check                                                                                                                                                   |
| --- | ------------------------------------------------------------ | ------- | ------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 059 | Task dialog: remove the ↑/↓ reorder buttons                  | change  | fixed  | Plan → ✎ on a library task: footer only Cancel / Save; drag still reorders                                                                                     |
| 060 | Server "today" is UTC: My day shows yesterday after midnight | bug     | fixed  | After deploy: /api/health shows timeZone Europe/Tallinn; 00:00–02:00 My day shows the new date                                                                 |
| 062 | Design system: one-off colours and values → tokens           | change  | fixed  | Light/dark: avatars, red Delete, Switch, dialog/menu dim+blur, toast over dialog, Login PIN spacing, Rooms grid at ~430px                                      |
| 063 | One shared DragGrip component for the drag handles           | change  | fixed  | Drag a Stock card, checklist group and task, a unit, a member: same handle look, grabbing cursor while dragging                                                |
| 064 | Desktop: page title centred in the top header                | change  | fixed  | Desktop: each page's title centred in the top bar (sidebar open/closed), description left, DateSwitcher right; long My day greeting truncates; phone as before |
| 065 | Day templates: storage, API and StockContext                 | feature | fixed  | Covered with #066 (no UI yet)                                                                                                                                  |
| 067 | MyDay sticky-progress test fails                             | bug     | fixed  | My day on a phone: progress bar above the greeting, stays at the top when scrolling                                                                            |
| 066 | Day templates: buttons in the Day column                     | feature | fixed  | Team → Plan: Save as template, pick on another day, footer Edit/Delete; phone width, et/ru                                                                     |
| 068 | Library tasks: last-done tracking (data)                     | feature | fixed  | Covered with #069 (no UI yet)                                                                                                                                  |
| 069 | Library tasks: last-done tracking (dialog and cards)         | feature | fixed  | Team → Plan → ✎ task → switch on, every 3 days → card shows red "—"; member Done → 0 green + name; 5+ days red; off → badge gone                               |
| 070 | Rename the "Team" page to "Dispatcher"                       | change  | fixed  | Admin: sidebar and page title say Dispatcher; et Dispetšer, ru Диспетчер; "Team members" text unchanged                                                        |
| 071 | Day column header: two tidy rows                             | change  | fixed  | Dispatcher → Plan, ru/en, desktop and phone: Day header is two rows; past day shows only the title                                                             |
| 072 | Library card: buttons on the second row                      | change  | fixed  | Dispatcher → Plan: title alone on row 1; "30 min 30 pts" (+ last-done badge) left and + ✎ 🗑 right on row 2; buttons and drag still work                        |
| 073 | Lazy page fails to load: raw dev error screen                | bug     | fixed  | Edit a lazy page file while the app is open, navigate to it: tab reloads by itself or shows the "Reload" screen inside the layout, never the dev error         |
| 074 | Library task: Delete moves into the task editor              | change  | fixed  | Dispatcher → Plan → Library: cards show + ✎ only; ✎ → trash bottom left → confirm → task gone, dialog closed; "New task" has no trash                          |
| 061 | Client "today" frozen at page load                           | bug     | fixed  | Leave Stock open past midnight, switch back: the date shows the new day without a reload                                                                       |
| 076 | Library card: ✎ top-right, + bottom-right                    | change  | fixed  | Plan → Library: ✎ top right, + bottom right (meta row, or description row), long titles wrap left of ✎                                                         |
| 075 | Plan: drag a day task onto the Library to remove it          | feature | fixed  | Plan: drag a Day task onto the Library → gone; ×3 group (one done) from a member tab → confirm → done copy stays; library cards still reorder                  |
| 078 | Plan: scroll while dragging a task                           | feature | fixed  | Plan with long Day/member lists: drag a library card near a column's bottom edge → it scrolls, drop at the end; phone width: the page scrolls                  |
| 077 | Day card: "→" assigns to the open member tab | feature | fixed | Plan: open Maria's tab, → on a Day card → last in her list; group ×3 → one copy moves; switch to Anna, → goes to Anna |
| 079 | Save as template on a changed day: update or new | feature | fixed | Plan: choose a template, reorder/add a task, Save as template → Update ‘Name’ or Save as new; untouched day shows the plain dialog |
| 080 | Dispatcher: extra browser vertical scroll bar | bug | fixed | Desktop, Dispatcher → Plan / Schedule / Profiles: no scroll bar on the browser window, only the app's own |
| 081 | shared/src/team.test.ts:460 typecheck error (doneAt number vs string) | bug | fixed | None (test data only) |
| 082 | /rooms: two tabs, Inspection and Status | feature | fixed | Admin: /rooms opens Status; Inspection → the old page; reload and back keep the tab; et/ru labels |
| 083 | /rooms Status tab: non-green rooms per unit | feature | fixed | Admin: /rooms Status; red room listed under its unit, set OK → gone; sorts and group filter survive reload; phone, et/ru |
| 084 | /rooms Status: room chips in a grid, status dropdown | change | fixed | Admin: /rooms Status; small room buttons in a grid; click → status menu; OK → chip gone after the name dialog; phone, dark mode |
| 085 | Room: button that clears a room's general cleaning history | feature | fixed | /cleaning as admin: open a room with cleanings → Clear history → confirm → history gone, tile red, Notes kept; housekeeper has no button; et/ru labels |
| 086 | Inspection: room list on the left, open card on the right | feature | fixed | ≥ 1024 px: tiles left, card right; tap a tile → card switches, highlighted; filter it out → card follows; phone unchanged; dark mode |
| 087 | Room card: unit groups expandable | change | fixed | Inspection: room with 2+ groups, tap a heading → units fold (name · count), tap again → back; full, compact and split card; et/ru; dark mode |
| 088 | Status: a room chip opens its room card on Inspection, unit group expanded | feature | fixed | Status: press a room chip → Inspection with that room's card (desktop right, phone compact in place), its unit's group open; change status there; Back returns; reload keeps it |
| 089 | Search fields share the row with their tabs or filters | change | fixed | Desktop: Rooms → Inspection search right of the tabs; Cleaning search and filters on one row; phone stacked |
| 090 | Status: a room chip opens its card beside the units, on the Status tab | feature | fixed | Status: press a room chip → card right, units left, chip ringed; another chip switches; × → full grid; change status there; phone: card above; Inspection as before |
| 091 | Status room card: only the pressed unit's group open | feature | fixed | Status: press a chip in a 2+ group room → only that unit's group open; another chip of the room → its group; Inspection all open |
| 092 | Button: show or hide units with green status (Inspection on, Status off) | feature | fixed | Inspection: "Show green" off hides green units in cards (kept after reload). Status: on shows green chips and units in the opened card; et/ru labels, phone row |
| 093 | Third theme "Aurora": colours, gradient, no palette button | feature | fixed | Toggle to Aurora (desktop, phone): gradient, white cards, black buttons, no palette button; reload keeps it; light brings the old palette back |
| 094 | Aurora: pill shapes, larger radii, Manrope font | feature | fixed | Aurora on a phone in Russian: Stock table, Rooms, Team board: pills, round cards, Manrope, nothing cut off; light/dark unchanged |
| 095 | Aurora: harmonious status colours, room chips and tiles | change | fixed | Aurora: /rooms Status and a room card, /cleaning, status menu; phone; light and dark unchanged |
| 096 | Aurora: round checkboxes with a themed tick | change | fixed | Aurora: Checklist tick/untick, task note, Settings roles; phone; light and dark unchanged |
| 097 | Aurora: Jakarta font, calm untranslated colour, rounded desktop menu | change | fixed | Aurora desktop: menu card, hide/show with ☰, low window scrolls; Russian and English fonts; untranslated names (admin); phone, light and dark unchanged |
| 098 | Stock Overview on phones: name column always narrow | change | fixed | Phone /stock: narrow name column, no word broken, open an item's rooms; Aurora bottom corners; desktop unchanged |
| 099 | Stock table on phones: numbers cut off in their fields | bug | fixed | Phone /stock in Aurora: three- and four-digit totals fully visible; table scrolls sideways; departures and group items dialog; light and dark |
| 100 | Stock Overview: mouse wheel scrolls the table sideways | change | fixed | Desktop /stock: wheel over the Overview scrolls days; past either end the page scrolls |
| 101 | Menu opens with a slide and a staggered entrance of its links | feature | fixed | ☰ on desktop and phone (all themes), fast repeated taps, reload with the menu open: no animation; reduced motion: instant |
| 102 | Content dissolves under the header when scrolling | change | fixed | Scroll /stock, /rooms (side panel), /my-day (score band, no fade), Dispatcher, a guide sheet; desktop and phone, all themes |
| 103 | The wheel scrolls the page over the menu and the top bar too | bug | fixed | Desktop: wheel over the top bar and menu on /stock, /rooms; low window: the menu scrolls first |
| 104 | Inspection grid: room tiles same style and size as General cleaning | change | fixed | /rooms grid next to /cleaning, desktop and phone, all themes; open a card and see the tiles |
| 105 | Inspection: an opened room lists all its units | bug | fixed | "Show green" off, open an all-green room (phone compact, desktop): units listed |
| 106 | Menu opening animation slower | change | fixed | ☰ on desktop and phone: opens in about 600 ms, the link ladder visible; closing as before |
| 107 | Switching menu items slides the page content sideways | feature | fixed | Click menu items down and up, desktop and phone, all themes; fast clicks; Back; /stock and /team after scrolling; reduced motion: no slide |
| 108 | Inspection: hide "Show green" where it has no effect | change | fixed | Phone /rooms: button only with full cards, gone with tiles; desktop: none; Status tab still has it |
| 109 | Inspection: the header title names the opened room | change | fixed | /rooms Inspection: phone open and close a tile; desktop pick rooms; Status keeps "Room statuses"; et and ru |
| 110 | The boxes logo is the menu button and rearranges as the menu opens | feature | fixed | Desktop and phone drawer: open/close, boxes rearrange (instant with reduced motion); tab icon; PIN screen; all themes |
| 111 | Clicking "Fomka" shows a random cat for 5 seconds | feature | fixed | Restart the server (CSP); click "Fomka" on desktop and phone: cat slides in top left, leaves after 5 s; second click: new cat; offline: nothing |
| 112 | The sliding page covers the cat for a moment | bug | fixed | Click "Fomka", then a menu item: the cat stays on top and does not move |
| 113 | Phone: page title in the header instead of "Fomka"; menu styled like desktop | change | fixed | Phone: each page's header, open a room, switch location, tap the title (cat); open/close the menu in every theme; desktop unchanged |
| 114 | Status tab: the header title names the opened room | change | fixed | Status: press a room chip: title "Status: 302"; switch chip, close the card; phone and desktop; Inspection unchanged |
| 115 | Menu button: one bigger box that opens and closes with the menu | change | fixed | Open/close the menu on desktop and phone, all themes: cube box, two top flaps open and shut; login and tab icon keep three boxes |
| 116 | Checklist: no date on the left; date switcher ends at the card’s right edge | change | fixed | /checklist desktop and phone, ru: one date, Today button ends at the card’s right edge |
| 117 | PIN rate limit bypassed with X-Forwarded-For without a proxy | bug | fixed | After deploy behind NPM: 10 wrong PINs on one phone lock only that phone; a proxy without the npm overlay needs TRUST_PROXY_HOPS=1 |
| 128 | The Vite dev server serves the database and backups over /@fs/ | bug | fixed | With `npm run dev`: the app loads; http://localhost:5173/@fs/<repo path>/data/stock.db answers 403 |
| 132 | "Download PNG" of the QR code is blocked by the CSP in production | bug | fixed | Production build on a throwaway DB: new code, Download PNG, scan it (never make a new code on the live server) |
| 150 | Aurora is the base look, three palettes, the old themes go | change | fixed | Three palettes on phone and desktop; a member with an old palette logs in; reload doesn't flash |
| 151 | Dark Aurora, Lagoon and Graphite | change | fixed | The six looks on phone and desktop; checkboxes and selected items readable in dark; reload doesn't flash |
| 118 | Simultaneous PIN changes can create duplicate PINs | bug | fixed | none |
| 152 | Switching menu pages: containers morph, divide and merge | feature | fixed | Desktop: Settings → Stock → General cleaning → Settings: cards divide and merge, soft outline, sharp text; tabs and title travel; cat still; fast clicks, Back, scrolled page; dark and palettes; phone: one card, no goo; reduced motion: instant |
| 125 | An explicit env PIN wins over another role’s default | change | fixed | none |
| 126 | Sessions expire on the server after one year | change | fixed | none |
| 127 | Restoring a member as archived ends their sessions | change | fixed | none |
| 129 | A bad or too large request answers 500 instead of 4xx | bug | fixed | Admin: restore from a file larger than 20 MB → "The file is too large.", not a server error |
| 153 | Room cards grow out of the pressed tile and return into it | feature | fixed | Status chip → card → another chip → ×; Inspection tiles, fast; General cleaning dialog with ×, Esc, click outside; phone (no goo), dark, reduced motion |
| 170 | Room tiles: smallest size, grouped by level, open card on the right | change | fixed | Inspection at ~980 px with the menu open: tile → card on the right, title closes it; sort, level, hide green, search, resize: tiles travel; General cleaning in the same blocks; phone: card in place |
| 172 | Status tab: the room chips are only as wide as the number | change | fixed | /rooms Status, desktop and phone: narrow chips in even columns, a long number is whole |
| 173 | Side room card: soft edges where it scrolls | change | fixed | Desktop, a room with many units, Status and Inspection: only the bottom edge soft at first, both in the middle, only the top at the end; none when the card fits; dark mode |
| 130 | Requests without a session get up to 20 MB of JSON parsed | bug | fixed | Admin: restore a real backup, upload a guide photo; log in with a PIN and the printed QR code |
| 159 | A date that is not in the calendar is accepted | bug | fixed | Stock and Checklist: entering and saving for today and past days works as before |
| 160 | Stock figures can be saved for any future year | bug | fixed | Admin: enter figures for today + 7, then export to Excel |
| 161 | An item multiplier for a group that does not exist is stored | bug | fixed | Stock: set and clear items per departure in a group's dialog |
| 171 | The menu opens and closes in the amorphous style | change | fixed | Menu button on desktop and phone, slowly and fast; dim area and link on the phone; reload with the menu open; dark, reduced motion |
| 174 | Restore inserts item multipliers for unknown groups | bug | fixed | Admin: restore a real backup; items per departure unchanged |
| 175 | An expired session sending over 10 kB gets 413, not 401 | bug | fixed | Log out in one tab, upload a photo in another: PIN screen; PIN and QR login |
| 155 | Flaky leak test: '9876' also matches the log line's "time" | bug | fixed | none |
| 121 | A failed logout is shown as done | bug | fixed | Phone, wifi off, Log out: the app stays and shows an error; wifi on: logs out |
| 122 | QR card: a failed status load lets the code be replaced without asking | bug | fixed | Admin, Settings with the server stopped: QR card shows an error and Try again only |
| 123 | QR key: with `npm run dev` the scanned phone lands on the PIN screen | bug | fixed | `npm run dev`: open the QR address in a private window: the housekeeper's page opens |
| 156 | Filters, sorting, tabs, lists and folds move instead of jumping | change | fixed | Desktop and phone: level, sort and view buttons; Rooms and Dispatcher tabs; library search; add, remove, drag a task; open instructions and an Overview row; type fast meanwhile; reduced motion |
| 178 | Restore: one bad entry silently empties a whole section | bug | fixed | Admin: restore a real backup; rooms, cleanings, team board as before |
| 180 | Excel export ignores the stock carried over by pruning | bug | fixed | Admin: Excel, today's Stock column equals the Stock page |
| 157 | Windows, menus and toasts grow out of their trigger and return into it | change | fixed | Settings → Add room, a delete question, language menu, a toast, a guide and its photo, the cat; close with ×, Esc, outside; phone, dark, reduced motion |
| 179 | Restore of a backup with a repeated id answers 500 | bug | fixed | Admin: restore a real backup: it loads as before |
| 181 | Restore keeps no copy of the data it replaces | bug | fixed | Admin: Restore warns about guide photos; data/backups gets a pre-restore file |
| 184 | A stock figure typed before midnight is saved to the next day | bug | fixed | Type in Income just before midnight, blur after: it lands on the old day |
| 158 | Everything that moves sideways: day and month paging, scrolling strips, photos | change | fixed | Stock, Counter, Checklist, Plan: ‹ › slowly and fast; Counter ‹ room ›; Schedule ‹ month ›; wheel over the Overview to both ends; a guide with several photos; phone, dark, reduced motion |
