# Project structure

Read this instead of exploring the tree: the "Where to change X" table, the file map, the API routes (`grep -n '^##'`, then `sed -n` one part). Never open `client/src/i18n/et.ts`/`ru.ts` (`i18n` skill), `package-lock.json`, `dist/`, `data/`. Behaviour: `docs/behaviour.md`.

## Where to change X

| Change                                  | Files (in order)                                                                                                                                                                                                    | Skill                |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------- |
| New page                                | `client/src/pages/<Page>.tsx` (+ `pages/<page>/`) → route in `App.tsx` → `NAV` in `components/layout/AppShell.tsx` → `nav.*` text                                                                                   | `ui`, `i18n`         |
| New UI text                             | `client/src/i18n/en.ts`, then `et.ts`/`ru.ts` at the same place                                                                                                                                                     | `i18n`               |
| New stored value / field                | `shared/src/types.ts` + `schemas.ts` (`backupSchema`, `normalizeStockData`) → `server/src/db/types.ts` → `db/sqlite/` (migration + method) → route → `StockContext` → component                                     | `sqlite-db`          |
| New request on existing data            | `shared/src/schemas.ts` (zod body) → `server/src/routes/<area>.ts` with `allow(perm)` → `StockContext` mutation → `server/tests/api.test.ts`                                                                        | `auth`, `ui`         |
| New permission / hide UI by role        | `shared/src/auth.ts` (`PERMISSIONS`, `FIXED`, `DEFAULT_ROLE_PERMISSIONS`) → `allow(perm)` on the route → `useAuth().can(perm)`                                                                                      | `auth`               |
| Stock rule (totals, consumption)        | `shared/src/stock.ts` + `stock.test.ts` only                                                                                                                                                                        | —                    |
| Checklist rule (task history, ticks)    | `shared/src/checklist.ts` + test                                                                                                                                                                                    | —                    |
| Room-card rule (statuses, cleanings)    | `shared/src/rooms.ts` + test                                                                                                                                                                                        | —                    |
| Team rule (points, progress, levels)    | `shared/src/team.ts` + test (zod bodies in `schemas.ts`)                                                                                                                                                            | —                    |
| Guide rule (read marks, localize)       | `shared/src/guides.ts` + test (zod bodies in `schemas.ts`)                                                                                                                                                          | —                    |
| Room card / room master setup UI        | `client/src/pages/rooms/` · `pages/Cleaning.tsx` + `pages/cleaning/` · `pages/settings/RoomSetupCard.tsx` (+ `UnitGroups`, `MasterList`, `CleaningThresholds`, `RoomDialog`) · `roomMutations`/`roomSetupMutations` | `ui`, `i18n`         |
| My day (a member's own day, phone)      | `client/src/pages/MyDay.tsx` + `pages/myday/` · `lib/taskGroups.ts` · `LevelBadge` · `lib/motion.ts` · NAV `needsMember` in `AppShell.tsx` · `member` in `AuthContext` · `myDay.*` text                             | `ui`, `i18n`, `auth` |
| Team page UI (Plan, Schedule, Profiles) | `client/src/pages/Team.tsx` (tab from the URL) + `pages/team/` · `teamMutations` in `context/stock/team.ts` · `team.*` text                                                                                         | `ui`, `i18n`         |
| Guides UI (reader, viewer, editor)      | `client/src/context/GuidesContext.tsx` · `lib/images.ts` · `pages/guides/` · `components/ui/PhotoViewer.tsx` · `guides.*` text                                                                                      | `ui`, `i18n`         |
| UI component used on several pages      | `client/src/components/ui/<Name>.tsx` + export in `components/ui/index.ts` + a case in `ui.test.tsx`                                                                                                                | `ui`                 |
| Colour / utility class                  | `client/src/styles/index.css` (tokens on `:root` (light) and `[data-theme='dark']`, palettes on `[data-palette]`, `@utility`)                                                                                       | `ui`                 |
| Backup / restore format                 | `shared/src/schemas.ts` (`backupSchema`, must still read old files) → `db/sqlite/rows.ts` (`snapshot`, `fill`)                                                                                                      | `sqlite-db`          |
| Excel export                            | `client/src/lib/excel.ts` (uses `math.series`)                                                                                                                                                                      | —                    |
| Env setting                             | `server/src/config.ts` → `.env.example` → `docker-compose.yml` → README                                                                                                                                             | —                    |
| A multi-session change                  | `docs/plan-<topic>.md` with numbered steps                                                                                                                                                                          | `plan-step`          |

## File map

The `ui` skill's "Page files" has each page file's details; here only the names.

### `shared/src/`

`@app/shared`, imported as TS source by server and client.

- `types.ts`: `StockData` and parts (`docs/behaviour.md` "Data model"); guide types (`Guide`, `GuideTopic`, `GuidePhoto`, `GuidePoint`, `GuideData`, `GuideMark` — not in `StockData`); `HISTORY_DAYS` (30) is the one history window (date switcher, `CHECKLIST_DAYS`, stock pruning).
- `schemas.ts`: zod request schemas (guide/topic/image bodies too); `backupSchema` (reads old backups with `''` blanks; carries optional `guides` text); `normalizeStockData`/`cleanRecord` (only real values stored); `pruneChecklist`.
- `auth.ts`: roles (`admin`, `housekeeper`, `reception` = `PIN_ROLES`; QR opens a housekeeper session), `PERMISSIONS` (`guides`, `guidesEdit` admin-only), `STAFF_ROLES`/`STAFF_PERMISSIONS` (`daily`, `checklist`, `count`, `cleaning`, `guides`), `DEFAULT_ROLE_PERMISSIONS`, `permissionsFor`, `can(role, perm, settings?)` (unknown role = nothing; admin-only permissions can't be given), `pinSchema`, login/link schemas.
- `stock.ts`: `createStockMath(state, { minDateStr })` → `dayFigures`, `calculateTotal`, `autoConsumption`, `roomSum`, `series`.
- `prune.ts`: `pruneStock(data, keepFrom)`: drops older stock data, carries the day before as `m`.
- `checklist.ts`: `newTask`, `tasksOn`, `isTaskOn`, `editTask`, `removeTaskIn`, `pruneTasks`, `itemCheckKey`/`checkTaskId`; groups: `taskGroupList`, `groupOf`, `tasksByGroup`, `moveTaskTo` + `applyTaskMove`, `removeTaskGroupIn`.
- `rooms.ts`: `roomStatusList`, `unitStatusOf`, `cleanThresholds`, `cleaningLevel`, `latestCleaning`, `sortRooms`, `removeUnitIn`/`removeStatusIn`/`removeTypeIn`/`removeRoomIn`, `pruneCleanings`; unit groups `unitGroupOf`, `unitGroupList`, `unitsByGroup`, `moveUnitTo` + `applyUnitMove`, `removeUnitGroupIn`.
- `names.ts`: names in several languages: `NAME_LANGS`, `displayName`, `hasOwnName`, `cleanNames`, `renameIn`, `createdName`, `localizeNames`.
- `team.ts`: team types, `DEFAULT_TEAM_LEVELS`, `teamLevels`, `nextLevel`, `TEAM_HISTORY_DAYS`, `emptyTeam`; rules `suggestPoints`, `dayProgress`, `memberDay`/`unassigned`, `memberLoad`, `placeDayTask`, `dayScore`, `monthScore`, `levelFor`, `normalizeTeam`, `pruneTeam`. Zod bodies in `schemas.ts`.
- `guides.ts`: guide limits (`GUIDE_*`), `guideMark`, `normalizeGuides`, `localizeGuides`, `topicImageIds`. Zod bodies in `schemas.ts`.
- `dates.ts`: local date helpers (`formatDate`, `parseDateLocal`, `addDays`, `todayLocal`, `dateRange`). `index.ts`: barrel.
- Each rule file has a `*.test.ts` next to it.

### `server/src/`

Express 5.

- `index.ts`: start order config → `db.init()` → `seedPins` → listen → graceful shutdown. `app.ts`: middleware, `/api` routers, serves `client/dist` (`/assets` immutable). `config.ts`: env via zod. `context.ts`: `{ config, db }`. `build.ts`: `{ builtAt, commit }` stamped by `tsup.config.ts` (`'source'` from source), shown by `GET /health`.
- `auth/`: `pins.ts` (scrypt PIN hashes storing their cost as `scrypt$<N>$<r>$<p>$<salt hex>$<key hex>`, still verifies old 3-part hashes at Node's defaults; `NODE_ENV=test` hashes at cheap test cost; `roleForPin`, `pinTakenBy`, `seedPins`: a role without a PIN gets its env/default one, or the first free of `0000`/`1111`/`2222`… with a warning), `sessions.ts` (`sm_session` cookie, SHA-256 of the token stored), `middleware.ts` (`session` reads settings once per request into `req.settings`, `requireAuth`, `allow(perm)`: role-permission changes count from the next request).
- `db/types.ts`: the `Db` interface (routes use only this). `db/index.ts`: creates the driver.
- `db/sqlite/`: one `createX(ctx)` per area, `ctx = { all, get, run, prepare, transaction, write }` (`Ctx` in `rows.ts`).
  - `index.ts`: connection, `write()`, `init`, `prune` (+ `pruneStockRows`/`pruneCleaningRows`/`pruneTeamRows`), `dailyBackup`, `importJson`; the `today` option is the clock (tests move it).
  - `rows.ts`: row types, `DATA_TABLES` (`TEAM_TABLES`, `GUIDE_TABLES`), `createRows` (`snapshot` rows → `StockData` + optional `guides`, `fill` reverse), `namedRepo`; guide rows and `guide_topic_id` mapping.
  - `items.ts` (items, groups, locations), `records.ts`, `counts.ts`, `tasks.ts` (tasks, task groups), `checklist.ts` (ticks, notes), `settings.ts` (card order, app settings; thresholds stored as text), `rooms.ts` (cards, unit statuses, cleanings, notes, units, groups, types, statuses), `team.ts`, `guides.ts` (guides, topics, images, per-member reads), `auth.ts`, `migrations.ts` (numbered, last 24 = guides).
- `routes/`: `auth.ts`, `checklist.ts`, `daily.ts`, `setup.ts`, `rooms.ts` (each route its own guard), `guides.ts` (`/guides`, `/guide-topics`, `/guide-images`; each route its own guard: reads `allow('guides')`, edits `allow('guidesEdit')`), `me.ts` (no `allow` except `guides` on `/guide-reads`: needs `req.memberId`, else 403), `team.ts` (`allow('team')`, template guide links). `data.ts`, `system.ts`.
- `seed/` (`npm run seed`, not in the build): `data.ts` `seedData(today)` deterministic demo data (7 items, 3 departure groups, 2 count locations, 14 days, 3 checklist groups, 29 room cards with 12 units in 3 groups and some untranslated names, a team with Anna 2001 and Maria 2002); `index.ts` `seed(db, { force, today, backupDir })` refuses a DB with data unless `force`, which saves the old data as `backups/pre-seed-<time>.json`. PINs and sessions are kept.
- `lib/`: `errors.ts` (`HttpError.*`), `params.ts` (`param()`, `dateParam()` else 400, `found()` null/false → 404), `logger.ts`.
- `middleware/`: `jsonPost.ts` (`requireJsonPost`: CSRF, #131), `validate.ts` (`validateBody(schema)` → 400 `BAD_REQUEST` with `details: [{ path, message }]`), `error.ts` (`notFoundHandler`; `errorHandler`: `HttpError` → `{ error: { message, code, details? } }`, bad JSON 400, else 500 `INTERNAL`).
- `tests/`: `helpers.ts` (app + temp DB per `setup()`).
  - `api.test.ts`: the data routes; **one DB for the whole file**, so a new test creates its own records instead of changing shared ones.
  - `auth`, `qr`, `roles` (old `worker` upgrade, reception PIN collision), `rolePermissions`, `team.members`, `team.planning`, `team.cleaning`, `team.plan`, `rooms`, `roomNotes`, `unitGroups`, `names` + `createNames`, `guides` (guide API), `guides.db` (guide storage), `guides.links` (template links, read marks on `/me`), `sqlite` (driver, migrations, import, backups), `seed` (all `*.test.ts`).

#### API routes (all under `/api`)

A create answers 201 with the entity, a delete 204, an update the entity; missing row 404 (`found()`), conflict 409, bad body 400; errors are `{ error: { message, code, details? } }`.

- **`auth`:**
  - `POST /auth/login` `{ pin }`: 10 wrong PINs per 15 min limit; role PINs first, then non-archived members' (a `housekeeper` session with `sessions.member_id`).
  - `GET /me` → `{ role, member?: { id, name, look? } }`. `POST /logout`.
  - `PUT /pins` `{ role, pin }` (admin): must differ from every other role's and member's (400 `details.pinTakenBy`); logs out that role's other shared-PIN sessions (QR and member sessions stay).
  - `GET /default-pins` (admin, `pins`): `{ roles }` still on their built-in PIN; shown by `components/layout/DefaultPinsWarning.tsx` in `AppShell`.
  - `GET`, `POST`, `DELETE /qr` (admin): `POST` answers `{ token }` once and revokes the old link and its sessions.
  - `POST /link` `{ token }` opens a `housekeeper` session (`sessions.link_id`: revoking/remaking the QR ends it; a PIN change doesn't).
- **`team`** (`allow('team')`):
  - `/team/members`: `POST` `{ name, pin }`; `PATCH /:id` `{ name?, archived?, salute? }` (archiving logs out; `salute` `{ text?, colors?, off? }`, all defaults = cleared); `PUT /:id/pin` → 204 (logs out); `DELETE /:id` → 204, 409 with day tasks (also deletes PIN, sessions, schedule); `PUT /order` `{ ids }`. A PIN taken by a role or any member (archived too) → 400 `details.pinTakenBy` (`admin`/`housekeeper`/`reception`/`member`).
  - `/team/templates`: `POST` `{ title, description?, minutes, points, special?, single?, color?, everyDays?, guideTopicId? }`; `PATCH /:id` (partial; `special: false` clears the star; `guideTopicId: null` removes the guide link); an unknown `guideTopicId` → 404; `DELETE /:id` → 204 (day copies stay; built-in General cleaning → 409); `PUT /order` `{ ids }`.
  - Day templates (#065): `POST /team/day-templates { name, date }` → 201 the template (snapshot of the day's tasks, the day remembers it) · `PATCH /team/day-templates/:id { name?, fromDate? }` (rename / overwrite tasks with that day's) · `DELETE /team/day-templates/:id` → 204 (days forget it) · `POST /team/days/:date/apply-template { templateId }` → `{ tasks }` (open tasks replaced, done stay, all in the pool; the day remembers it). Name taken (case-insensitive) → 400 `details.nameTaken`; unknown id → 404.
  - `POST /team/days/:date/copy-to-next` → `{ tasks }` of the next day: copies every task of `:date` there unassigned, not done, cleaning without a room, after deleting that day's open tasks (done ones stay); 400 when the next day is before today.
  - `/team/days/:date/tasks`: `POST` `{ templateId, memberId?, index?, count? }` → 201 the copy (`count` 1–20 → array, consecutive from `index`, one transaction; 404 unknown template, 400 unknown/archived member); `PATCH /:id` `{ memberId: string | null, index? }` (assign, move, unassign, reorder); `PATCH /:id` `{ roomId: string | null }` (cleaning task's room: 400 ordinary task, 404 unknown room, 409 room on another card that day or task done); `PATCH /minutes` `{ ids, minutes }` (1–50 ids, 1–600 min; all copies get the minutes and scaled points, one transaction → the tasks; 404 unknown id, nothing changed); `PUT /:id/done` `{ done }` (`doneAt` set/cleared, any day; a cleaning task records/removes its room's cleaning, 409 without room); `DELETE /:id` → 204. Bad `:date` → 400.
  - `PUT /team/schedule/:memberId/:date` `{ hours }` (quarter hours 0–24; 0 = removed) → `{ memberId, date, hours }`; 404 unknown member.
- **`me`** (member sessions only; others 403):
  - `GET /me/day` → `{ member: { id, name, salute? }, date (today), tasks, progress, today (dayScore), month ({ points, stars }), levels }`; cleaning tasks carry `room` (`TaskRoom`); a task whose template links an existing guide topic carries `guide: { topicId, mark }`.
  - `GET /me/guide-reads` (`guides`) → the member's `{ [topicId]: readAt }`; `PUT /me/guide-reads/:topicId` (`guides`) marks it read now → `{ topicId, readAt }`; 404 unknown topic.
  - `PUT /me/look` `{ palette?, theme?, lang? }` (missing keeps; bad value 400) → the stored look (`{}` = defaults).
  - `PUT /me/tasks/:id/done` `{ done }` → same shape as `GET /me/day` (with the guide marks); 404 another member's or another day's task; 409 cleaning task without room.
  - `POST /me/tasks/:id/note` `{ text }` → 201 room note (own done cleaning task of today; 409 not done, 400 not cleaning).
- **`checklist`:**
  - `/tasks`: `POST` (`from`, optional `group`), `PATCH /:id` (`from`), `DELETE /:id/:date`, `PUT /order` `{ ids, move?: { id, group } }`.
  - `/task-groups` (`tasks`): `POST`, `PATCH /:id` `{ name }`, `PUT /order` `{ ids }`, `DELETE /:id` (tasks move to the group above, or below for the first; the last group → 409).
  - `PUT /checks/:date/:taskId` `{ done, item? }` → the day's ticks (`item` ticks one instruction line). `PUT /notes/:date` `{ text }`.
- **`setup`:** `/items`, `/groups`, `/locations` (POST/PATCH/DELETE; item create and rename take `lang?`); `PUT /stock-cards/order`; `PATCH /settings` (one cleaning threshold is checked against the stored other, 400 unless green < yellow; `rolePermissions` = the whole staff matrix, staff permissions only else 400, equal to defaults = row deleted; `teamLevels`).
- **`rooms`:**
  - `POST /rooms` `{ number, type?, note? }` (`setup`; duplicate → 409).
  - `setup` also: `PATCH /rooms/:id` (`type: ''`/`note: ''` clear; taken number 409), `DELETE /rooms/:id`, `PUT /rooms/:id/units/:unitId` `{ status, by, note? }`, `PATCH /room-notes/:id` `{ text }` (not blank), `DELETE /room-notes/:id`.
  - `cleaning` (admin, housekeeper): `POST /rooms/:id/cleanings` `{ date, by, note? }` (earlier day allowed and sorted behind later ones, future 400; a non-blank note becomes a room note on that day; → `{ cleanings, notes }`); `POST /rooms/:id/notes` `{ by, text }` (dated today, no cleaning; → the room's notes). `DELETE /rooms/:id/cleanings` is `setup` (admin): clears the room's history, 204.
  - `setup`: `/room-units`, `/room-unit-groups`, `/room-types` (`{ name, lang? }`), `/room-statuses` (`{ name, color, lang? }`), each `POST`, `PATCH /:id`, `DELETE /:id`, `PUT /order` `{ ids }`. Last status → 409; a unit group with units → 409; `POST /room-units { name, group?, lang? }` (none/unknown group = first group or a new default); `PUT /room-units/order` also takes `move: { id, group }`.
- **`daily`:** `PATCH /records/:itemId/:date`; `PUT /departures/:groupId/:date`; `PUT /counts/:date/:locationId/:itemId` → the whole day's counts.
- **`guides`** (reads `guides`, edits `guidesEdit`; each route guarded in `routes/guides.ts`):
  - `GET /guides` → `GuideData` (text only, ordered by `pos`).
  - `POST /guides` `{ title, lang? }`; `PATCH /guides/:id` `{ title?, lang? }`; `DELETE /guides/:id` → 204 (topics and images go too); `PUT /guides/order` `{ ids }` → guides.
  - `POST /guides/:id/topics` `{ title, text?, lang? }` → 201 the topic; `PATCH /guide-topics/:id` `{ title?, text?, photos?, checklist?, lang?, minor? }` (saves content, sets `revisedAt` unless `minor`); `DELETE /guide-topics/:id` → 204; `PUT /guides/:id/topics/order` `{ ids }` → topics. Unknown guide/topic → 404.
  - `POST /guide-images` `{ full, thumb, w, h }` (base64 JPEG/PNG/WebP of the same format, full ≤ 8 MB) → 201 `{ id, w, h }`, else 400. `GET /guide-images/:id` (or `?size=thumb`) → the bytes with `Content-Type` and `Cache-Control: private, max-age=31536000, immutable`; 404 unknown.
- **`data`:** `GET /data` (`team` only with the `team` permission; team days windowed to HISTORY_DAYS + 2, `?full=1` all, for Backup; guide text as `guides` only on `?full=1` and when the role has `guides`), `POST /restore` (accepts optional `guides`; without it the stored guides stay). **`system`:** `GET /health` → `{ status, db, uptimeSec, builtAt, commit }`.

#### Server details

- **Env:** `ADMIN_PIN`/`HOUSEKEEPER_PIN`/`RECEPTION_PIN` (first start; default 1234/1111/0000; must differ; `WORKER_PIN` = old name of `HOUSEKEEPER_PIN`, migration 6 renamed the `worker` PIN/sessions). `SQLITE_PATH` (default `data/stock.db`). `BACKUP_DAYS`: how long daily `data/backups/db-YYYY-MM-DD.json` snapshots are kept (written before the day's first change), and the `pre-restore-*.json` copies Restore writes first.
- **Old JSON data:** on the first start with an empty DB, `JSON_DB_PATH` (old `data/db.json`) is imported and renamed `db.json.imported`.
- **Sessions:** `sm_session` cookie (random token, SHA-256 stored, httpOnly, 1 year). Auth rows live in `db.auth`, not in `StockData` or backups.

### `client/src/`

React 19, Vite, Tailwind 4, React Router 7. The dev server reads files only from `client/`, `shared/` and `node_modules/`, never database files (`server.fs` in `vite.config.ts`).

- `main.tsx`, `App.tsx`: provider stack (I18n → Theme → Toast → Confirm → Auth → Date → Stock → Guides → Router) and the lazy route table.
- `context/`:
  - `AuthContext.tsx`: session check, QR `?key=` exchange, Login until signed in. `useAuth()` → `{ role, can, ready, logout }`; `can` reads `PermissionsContext.ts` (filled by `StockProvider` from `data.settings`); `ready` false until the first load (`AppShell`/`HomeRedirect` don't redirect before it).
  - `StockContext.tsx`: the dataset (`data` with names in the UI language via `localizeNames`; `rawData` with all versions, for Backup), polling (`POLL_MS`, all of `GET /api/data` every 15 s on purpose), `send()` and `edit(key, fn)` (`useStock()`; `ui` skill). Its test: optimistic edit, failure → toast + reload, stale poll can't overwrite an edit (`version`), no poll while typing, `setCount` rethrows.
  - `stock/mutations.ts`: the public barrel: `StockMutations` interface, `createMutations({ edit, send, data })` (`useMutations` memoizes), `editData(prev, key, fn)` (copies only the named top-level keys) and `DataKey`/`Edit`/`Send`. The mutations live in `stock/shared.ts` (`Deps`, `Edit`, `Send`, `editData`, the `named`/`moved`/`renameRow`/`insertNewest` helpers), `stock/setup.ts`, `stock/daily.ts`, `stock/checklist.ts`, `stock/settings.ts`, `stock/rooms.ts`, `stock/roomSetup.ts` and `stock/team.ts`.
  - `GuidesContext.tsx`: guides loaded lazily (`GET /guides` + `/me/guide-reads` via `ensureLoaded` when `useGuides()` / `useGuideReads()` mounts): `data` (shown in `localizeGuides`), `rawData`, `loading`, `loadError`, `reload`, optimistic guide/topic mutations (`addGuide`, `renameGuide`, `removeGuide`, `moveGuide`, `addTopic`, `updateTopic`, `removeTopic`, `moveTopic`, `uploadGuideImage`; failure → toast + reload); read marks: server for members, `localStorage['fomka.guideReads']` for shared sessions (`markRead`). Test: lazy load, localized data, optimistic read/rename + failure reload, shared reads.
  - `DateContext.tsx` (selected day, −30…+7), `I18nContext.tsx` (`useI18n()` → `{ t, locale, lang, setLang }`), `ConfirmContext.tsx`, `ToastContext.tsx`, `ThemeContext.tsx` (light/dark + palettes Aurora/Lagoon/Graphite: `localStorage` per device, or the member's `look` via `bindMember`).
- `components/ui/`: the UI kit (barrel `index.ts`; props in the `ui` skill), incl. `LevelBadge` (`LEVEL_TONES`), `PhotoViewer` (full-screen guide photo overlay: swipe, pinch/double-tap zoom, pan, swipe-down close, history entry), `AddForm`, `ClearableInput`, `ColorSwatches` (colour radio row + none), `DragGrip` (the shared drag handle); `ui.test.tsx`. `components/Salute.tsx`: fireworks canvas (optional `colors`; skipped with reduced motion).
- `components/layout/`: `AppShell.tsx` (hamburger toggles the desktop sidebar, remembered in localStorage `fomka.sidebar`, link click keeps it; phone: the same card over the page, below the header; both are `Menu.tsx`: mounted, `inert` when closed, moved by `lib/menuMorph.ts`; `NAV` with each entry's `perm`, full-width top bar with the logo menu button + name + switchers, role redirect: a page the role can't open and `/` go to its home: admin `/stock`, housekeeper `/counter`, reception `/checklist`; none → `NoPages`; pages never redirect themselves), `BoxesLogo` (the three stacked boxes: Login, like the favicon), `BoxIcon` (the header menu button: a cube-shaped box whose two top flaps open while the menu is open), `CatButton` (the app name in the header: a click shows a random cat from cataas.com for 5 s, portalled to `body`), `PageHeader` (the h1 is portalled into a header slot via `PageTitleContext`: centred on desktop, in place of the app name on a phone; the description stays in the page), `DateSwitcher`, `LanguageSwitcher`, `ThemeToggle`, `PaletteToggle`, `RouteError` (route `ErrorBoundary`: a failed lazy import reloads once, guarded 10 s, else a Reload screen; `main.tsx` also reloads on `vite:preloadError`).
- `pages/` (page + folder of parts):
  - `Stock.tsx` + `stock/`; `Counter.tsx` + `counter/`; `Checklist.tsx` + `checklist/` (incl. `noteText.ts`); `Rooms.tsx` (tabs; `/rooms` = Status, `/rooms/inspection`) + `rooms/` (`StatusTab.tsx` + `StatusUnitCard.tsx`, `statusView.ts` pure rules, `useStatusView.ts`; `Inspection.tsx`; `roomView.ts` pure view rules, also for `/cleaning`); `Cleaning.tsx` + `cleaning/`; `MyDay.tsx` + `myday/` (`order.ts` `myDayGroups`, `motionTiming.ts`); `Team.tsx` + `team/` (incl. `useDragAutoScroll.ts`: edge auto-scroll during Plan drags); `Settings.tsx` + `settings/`; `Login.tsx`, `NotFound.tsx`.
  - File lists and roles: `ui` skill "Page files".
- `lib/`:
  - `api.ts`: `api.get/post/put/patch/delete`, `ApiError`, `apiErrorMessage(err, t)`; fires `auth:expired` on 401.
  - `format.ts` (`formatLongDate`), `numbers.ts` (`parseQty`, `parseNumber`, accept `2,5`), `cn.ts`, `download.ts`, `search.ts` (`foldText`, `matchesText`).
  - `motion.ts`: `prefersReducedMotion()`, `useCountUp(value)`.
  - `morph.ts`: pure geometry of containers flowing, dividing and merging (`flows`, `flowBoxes`, `spring`, `MORPH_MS`); `morphDom.ts`: draws it (`takeShot` before the DOM change, `playMorph` after). Used by `components/layout/PageMorph.tsx`, the page wrapper in `AppShell`. `cardMorph.ts`: a room card growing out of its tile and back (`CARD_MORPH_MS`), used by `pages/rooms/RoomMorph.tsx`. `windowMorph.ts`: dialogs, menus, sheets, toasts and the cat growing out of what was pressed and back, on the moves of `cardMorph.ts` (`WINDOW_MORPH_MS`, `POPOVER_MORPH_MS`), used by `components/ui/WindowMorph.tsx`. `menuMorph.ts`: the menu growing out of its button and back (`MENU_MORPH_MS`), used by `components/layout/Menu.tsx`. `flow.ts`: everything inside a page moves to its new place by itself (one watcher, owned by `PageMorph`; `components/ui/TabMorph.tsx` for tab panels). `reflow.ts`: tiles and cards travel to their new places (also by `RoomMorph`). `useSplit.ts`: is the content wide enough for a list with a card beside it.
  - `glide.ts`: sideways scrolling with inertia (`glideTo`, `glideBy`); `useSideFade.ts`: soft edges of a sideways strip, used by `components/ui/SideScroll.tsx`, `Tabs` and the Overview. `components/ui/PageTurn.tsx` (`PageTurn`, `TurnText`): another day, month or room turns like a page, on the `turn` mode of `morphDom.ts` (`TURN_MS`).
  - `images.ts`: `prepareImage(file)` (browser canvas: EXIF rotation via `createImageBitmap`, long side ≤ 2560 px JPEG 0.85 + 480 px thumb 0.8), `fitImage`, `guideImageUrl(id, 'full' | 'thumb')`; test with mocked canvas/bitmap.
  - `taskGroups.ts`: identical day-task copies as one display group: `groupDayTasks` (Day column), `groupMemberTasks` (My day, member panel), `groupStatus`, `planStepper`.
  - `useIsDesktop.ts`: true from `lg` (1024 px), for layouts CSS can't switch (the Inspection split view).
  - `useDragSort.ts`: grip (or ↑/↓) reordering, vertical or `free` rows. `useListsDragSort.ts`: the same across several lists (tasks in groups, units in groups). Both use `dragScroll.ts` for page rects, placement and the edge scroll.
  - `dragScroll.ts`: pure drag geometry (tests): `pageBox`, `rowMid`, `boxAt`, `placement`, `edgeStep`, `edgeScroll`; also `pages/team/useDragAutoScroll.ts`'s edge step.
  - `roomColors.ts`: status colour id → `dot`/`text`/`soft`/`border`/`stripe` classes, plus `hoverSoft`/`tint` (test checks every colour has tokens).
  - `backup.ts`: `hasData(data)`, `backupCounts(data)` (Restore confirmation).
  - `untranslated.ts`: `useUntranslated()` → `(entity) => { className, title }` marking `nameMissing` names, admin only.
  - `excelRows.ts`: `hasExcelData`, `cleaningSheet` (testable without ExcelJS). `excel.ts`, `qr.ts`: only via dynamic `import()` (ExcelJS ~1 MB).
- `i18n/`: `en.ts` (source; shape = `Messages`), `et.ts`, `ru.ts`, `plural.ts`, `i18n.test.tsx`.
- `styles/index.css`: tokens (incl. 10 room status colours `--status-<colour>` and `-soft`, the viewer's dark `--viewer-bg`/`--viewer-fg`, light and dark), iOS 16px fields, `val-*` / `no-spin` utilities.
- `test/`: `setup.ts`, `fetch.ts` (`mockApi`, `unauthorized`), `fixtures.ts` (`stockFixture(extra)`, `mockApp(role, data, route, member?)` for whole-app tests, `mockPageApi({ role, member, data, full, restore, qr, route })` for the shared `/auth/me`, `/data`, `/data?full=1`, `/auth/qr` and `/restore` routes, `today`, `yesterday`), `render.tsx` (`installShims()`: `matchMedia`, `<dialog>` `showModal`/`close`, `Element.scrollTo`; `renderPage(ui)` wraps a page in the full provider stack incl. `GuidesProvider`). Page tests render a page with `renderPage` + `mockPageApi` instead of hand-building providers; whole-app tests call `installShims()` and render `<App/>`. Other tests sit next to their code (`pages/*.test.tsx`, `context/*.test.tsx`); `Roles.test.tsx` (NAV and redirects per role; `vi.resetModules()` per test), `CounterSalute.test.tsx`.

### Root

- `deploy.sh` (backup, rebuild, health wait, rollback; deploys `production`), `Dockerfile`, `docker-compose.yml`, `.env.example`, `docker-compose.npm.yml` (joins Nginx Proxy Manager's network, alias `fomka-app`, via `COMPOSE_FILE`).
- `docs/behaviour.md`; `docs/plan-*.md` (step plans, deleted when done); `docs/ISSUES.md` + `docs/issues/NNN-*.md` (tracker); `docs/manual-test.md`.
- `.claude/skills/manual-test/session.sh`: isolated app copy (server :3100, Vite :5174, DB in gitignored `.manual-test/`). `.claude/agents/`: `step-runner`, `issue-fixer`.
