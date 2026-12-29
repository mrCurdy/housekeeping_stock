---
name: auth
description: Fomka's PIN login and roles (admin, housekeeper, reception; the QR code logs in as housekeeper). Use when adding or changing an API route (it needs a guard), when hiding UI by role, or when changing the role matrix, PINs, sessions or QR access.
---

# Auth: roles, guards, hiding UI

**The long-printed QR code must keep working** (`server/tests/qr.compat.test.ts`): never change the
link format (`/?key=`, older `/counter?key=`), `POST /auth/link`, the token hashing or the
`qr_links` rows, add an expiry, or force HTTPS, a host or a port. A change that needs one of these
stops and asks the user.

## The matrix (`shared/src/auth.ts`, the only source; the ticks below are the defaults)

| permission   | what                                                                                                                                                                                                          | admin | housekeeper | reception |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----- | ----------- | --------- |
| `setup`      | items, groups, rooms (add/rename/delete, items-per-departure), room master setup (units, statuses, types, thresholds), room cards (add, note, number, type, delete, unit statuses), room notes (edit, delete) | ✓     |             |           |
| `tasks`      | checklist task editing (add/edit/reorder/remove)                                                                                                                                                              | ✓     |             |           |
| `restore`    | `POST /restore`                                                                                                                                                                                               | ✓     |             |           |
| `pins`       | `PUT /auth/pins`                                                                                                                                                                                              | ✓     |             |           |
| `qr`         | `GET/POST/DELETE /auth/qr`                                                                                                                                                                                    | ✓     |             |           |
| `daily`      | departures, records (consumption, income, manual stock)                                                                                                                                                       | ✓     |             |           |
| `checklist`  | ticks, notes                                                                                                                                                                                                  | ✓     |             | ✓         |
| `count`      | room counts                                                                                                                                                                                                   | ✓     | ✓           |           |
| `cleaning`   | register general cleanings with a note (`POST /rooms/:id/cleanings`)                                                                                                                                          | ✓     | ✓           |           |
| `guides`     | read the guides and their photos (`GET /guides`, `GET /guide-images/:id`)                                                                                                                                     | ✓     | ✓           |           |
| `guidesEdit` | write guides, topics and photo uploads (`POST/PATCH/DELETE /guides…`, `/guide-topics…`, `POST /guide-images`)                                                                                                 | ✓     |             |           |
| `team`       | Team stage: members, task library, day planning, schedule, level thresholds                                                                                                                                   | ✓     |             |           |

**Editable staff permissions:** the admin can change the housekeeper/reception columns for the five
`STAFF_PERMISSIONS` (`daily`, `checklist`, `count`, `cleaning`, `guides`) in Settings → Roles (`RolesCard`).
They are `settings.rolePermissions` (`rolePermissionsSchema`, stored as JSON in the `settings` table,
carried by backups; unset or equal to `DEFAULT_ROLE_PERMISSIONS` = not stored). Admin-only permissions
and the `admin` role are fixed. `can(role, perm, settings?)` / `permissionsFor(role, settings)`
read it; without settings they give the defaults.

`PIN_ROLES` = admin, housekeeper, reception (one PIN each, all different). The old `worker` role
became `housekeeper` (migration 6 renamed its PIN and sessions), and the old today-only QR
`counter` role too (migration 9 renamed its sessions); `can()` gives an unknown role nothing.

Reading (`GET /data`, Excel, Backup) needs only a login; `?full=1` adds the team only with `team` and guide text only with `guides`. To change the fixed part or the defaults, edit `FIXED` / `DEFAULT_ROLE_PERMISSIONS`
and `shared/src/auth.test.ts`; never check role names directly elsewhere, always `can(role, perm)`.
A new kind of action gets a new `Permission`.
Never rename or remove a permission name without still accepting the old one in restored backups.

## Server

- `server/src/auth/middleware.ts`: `session` (cookie → `req.role`, `req.sessionHash`, `req.memberId`),
  `requireAuth` (mounted in `app.ts` after the public routers: `system`, `auth`), `allow(perm)`.
  `session` also loads `req.settings` (`db.settings.read()`, once per request), and `allow` checks
  `can(req.role, perm, req.settings)`, so a change to the role permissions counts from the next
  request without logging anyone out. Tests: `tests/rolePermissions.test.ts`.
- **Guarding a new route:** a router mounted on its own path gets the guard in `app.ts`
  (`api.use('/things', allow('setup'), thingsRouter(ctx))`). A router mounted at `'/'` guards each
  route inside its file (`r.put('/x/:date', allow('daily'), validateBody(…), …)`), because a guard on
  a `'/'` mount would also turn unknown routes into 403. Guides (`routes/guides.ts`) do this: read
  routes `allow('guides')`, edit routes `allow('guidesEdit')`.
- Tests: `server/tests/helpers.ts` gives `api()` (admin agent), `request()` (no session) and
  `login(pin)` (`ADMIN_PIN` 1234 / `HOUSEKEEPER_PIN` 1111 / `RECEPTION_PIN` 0000). Add a 403 case
  to the `adminOnly` list in `tests/auth.test.ts` for every admin-only route (it runs for both
  staff roles). `tests/roles.test.ts`: the upgrade from `worker`.
- CSRF: a `POST` must be `application/json` even without a body (`middleware/jsonPost.ts`, 415). In supertest a bodyless post needs `.type('json')`; `client/src/lib/api.ts` already sends it.
- PINs: scrypt hashes in `pins` (`auth/pins.ts`); sessions: SHA-256 of the cookie token in
  `sessions` (`auth/sessions.ts`). Storage is `db.auth` (see the `sqlite-db` skill); it isn't part
  of backups. A session older than a year (`MAX_AGE_MS`, from `created_at`) is deleted at lookup
  (401); the QR link never expires. Changing a PIN deletes that role's sessions (except the admin's own). A PIN another
  role has → 400 (`pinTakenBy`). `seedPins` (env `ADMIN_PIN`/`HOUSEKEEPER_PIN` (alias
  `WORKER_PIN`)/`RECEPTION_PIN`, else 1234/1111/0000) seeds env PINs before defaults and gives a role
  whose PIN is taken the first free of 0000/1111/2222… (skipping defaults still to be seeded), logged.
- Members (Team stage): `POST /team/members { name, pin }` stores the member's own scrypt hash in
  `member_pins`. `POST /auth/login` tries the role PINs, then non-archived members' PINs
  (`memberForPin`) → a `housekeeper` session with `sessions.member_id`; `session` sets
  `req.memberId`, and `GET /auth/me` adds `member: { id, name }` (name read live). A member that is
  archived or deleted makes its sessions count as logged out (401). Archiving, a member PIN change
  and deleting a member delete their sessions; a shared housekeeper PIN change doesn't
  (`deleteSessions` only touches `member_id IS NULL AND link_id IS NULL`). All PINs — the three
  role PINs and every member's, archived included, but not PINs of members that no longer exist (`memberPins()` joins `team_members`; `fill()` with `team` and `init()` delete orphan `member_pins` and their sessions, plus the sessions of archived members) — differ: `pinTakenBy`/`assertPinFree` → 400
  with `details.pinTakenBy` (`admin`/`housekeeper`/`reception`/`member`), also on `PUT /auth/pins`.
  A route changes a PIN only through `claimPin(db, pin, except, write)`, which queues check + hash +
  write so parallel requests can't take the same PIN.
  Tests: `tests/team.members.test.ts`.
- Member-only routes (`/me/*`, `routes/me.ts`) have no router `allow`: a guard answers 403 unless
  `req.memberId` is set (incl. `POST /me/tasks/:id/note`); `GET /me/guide-reads` and
  `PUT /me/guide-reads/:topicId` also carry `allow('guides')`. A cleaning day task's room is set by
  the admin only (`PATCH /team/days/:date/tasks/:id { roomId }`, `allow('team')`). Tests:
  `tests/team.me.test.ts`, `tests/team.cleaning.test.ts`, `tests/team.plan.test.ts`.
- QR: at most one row in `qr_links` (SHA-256 of the token; the token itself is only returned by
  `POST /auth/qr`). `POST /auth/link { token }` (public, same rate limiter as login) starts a
  `housekeeper` session with `sessions.link_id` set, so it follows the housekeeper permissions;
  regenerating or revoking deletes every session with a `link_id`, while a housekeeper PIN change
  deletes only the PIN sessions (`link_id IS NULL`). Tests: `tests/qr.test.ts` (`env.agent()` = cookie-keeping, no session).
- The login/link rate limit is keyed by `req.ip`; `trust proxy` = `TRUST_PROXY_HOPS` (default 0,
  `docker-compose.npm.yml` sets 1). Never hard-code it. Tests: `tests/harden.login.test.ts`.

## Client

- `client/src/context/AuthContext.tsx`: `AuthProvider` (in `App.tsx`, outside the router) checks
  `/auth/me`, exchanges `?key=` first, and renders `pages/Login.tsx` while there is no session.
  `lib/api.ts` dispatches `AUTH_EXPIRED` on a 401 outside `/auth/*` → back to the PIN screen.
- `useAuth()` returns `{ role, can, ready, logout }`. `can` uses `settings.rolePermissions` from
  `PermissionsContext` (filled by `StockProvider`); `ready` is false until the first `/data` load,
  and `AppShell`/`HomeRedirect` don't redirect before it. Hide controls with `can('setup')` etc. — hiding is
  only convenience; the server guard is what enforces it. Where a role can't edit, show the value
  as plain text (item/group names) or a disabled field (the Stock figures without `daily`) and use
  `t.common.askAdmin` in empty states.
- Pages per role: a `NAV` entry's `perm` hides it, and `AppShell` redirects a path under a NAV
  entry the role can't open to its home page (`homePath`: the first entry whose `perm` it
  has; `/stock` needs `daily`, so admin → /stock, housekeeper → /counter, reception →
  /checklist). An entry with `needsMember` (My day) is also shown only to a member session
  (`useAuth().member`, from `GET /auth/me`; after a PIN login `AuthContext` asks `/auth/me` for it),
  so a member lands on /my-day and the shared housekeeper is redirected from it. A role left no page at all sees a "no pages" notice (`NoPages`) instead. The index route is `HomeRedirect`. Pages don't redirect themselves. Test:
  `client/src/Roles.test.tsx`.
  Hidden now: item add/rename/remove (`ItemsCard`), group controls and ⚙ (`DeparturesCard`),
  Manage rooms (`Counter`), task ✎ and "New task" (`TaskList`, `Checklist`), Restore (`pages/settings/DataCard`),
  the `/rooms` page itself and its NAV entry (`setup`; others are redirected) with its "Open Settings" links (`Rooms`; the master
  setup and "Add room" / the room list (`RoomDialog`) are in `RoomSetupCard` on the admin-only Settings page),
  and the Settings NAV entry (`perm: 'pins'` on a `NAV` item in `AppShell`, which also redirects
  `/settings` without `pins`); `/counter` (`count`), `/checklist` (`checklist`), `/cleaning`
  (`cleaning`) the same way.
- `pages/Settings.tsx`: one PIN form per `PIN_ROLES` role (`PUT /auth/pins`; a 400 means "another role has this PIN"; texts keyed by role: `settings.pins.label/hint/changed[role]`) and the
  QR card (`GET/POST/DELETE /auth/qr`, drawn by `lib/qr.ts`). Test: `pages/Settings.test.tsx`.
- Tests: `client/src/test/fetch.ts` `mockApi((method, path, body) => reply)` stubs `fetch`;
  see `context/AuthContext.test.tsx` and `pages/Login.test.tsx`.
