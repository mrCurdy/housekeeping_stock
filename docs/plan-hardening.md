# Plan: Hardening (Phase: app functionality)

Goal: check every function point for correct logic, access, data leaks, data transfer and storage,
and fix what is broken. **Finished 2026-12-28** (the `run-hardening` and `test-ticket` skills and the
`tester` agent were removed afterwards; git keeps them). One ticket = one tester session. Results go to `docs/hardening/Hnn.md`, defects to `docs/ISSUES.md`.
Tickets run in order: access first, then data, then features, then the client and operations.
The listed points are a starting list: the tester completes it from the code.

## A. Access and security

- [x] **H01. Login and PINs** (`auth`): `POST /auth/login`, rate limit (per what? behind a proxy, parallel guesses), PIN rules and uniqueness, `PUT /pins`, first-start and env PINs, default PINs left in production, hashing, timing.
- [x] **H02. Sessions** (`auth`): cookie flags over http/https, lifetime, `GET /me`, logout, what ends a session (PIN change, archive, delete, QR revoke, restore), stale and forged cookies, auth tables never in backups.
- [x] **H03. QR login** (`auth`): create, replace, revoke, `POST /link`, token strength, storage and reuse, token in URL, history and logs, rate limit.
- [x] **H04. Authorization matrix** (`auth`): every route × no session, admin, housekeeper, reception, member; editable role permissions; a route list test so a new unguarded route fails; method and path variants.
- [x] **H05. Data leaks** (`auth`): what `GET /data` (+ `?full=1`) gives each role (team, members, salary-like hours, notes, guides, settings), `/me/*` and other ids (IDOR), guide images and their cache headers, `/health`, error bodies and stack traces, request logs, snapshot files reachable over HTTP, static files and path traversal.
- [x] **H06. HTTP surface**: helmet/CSP, CORS, CSRF (cross-site POST with the cookie), body parsing and size limits **before** login, content types, malformed JSON, unknown routes, SPA fallback, request flooding of expensive routes.

## B. Data: input, storage, transfer

- [x] **H07. Input validation** (all routers, `shared/src/schemas.ts`): every body, param and query: dates (bad, far, leap), numbers (negative, NaN, huge, fractions), strings (empty, huge, Unicode, HTML), ids (unknown, `__proto__`, very long), extra fields, arrays with repeats.
- [x] **H08. Database** (`sqlite-db`): SQL built from input, one transaction per change, rollback on error, migrations from each old version and twice, old `db.json` import, orphans after deletes, duplicates, WAL and concurrent writes, damaged or locked file.
- [x] **H09. Backup, restore, snapshots** (`sqlite-db`): full round trip of every table, restore of old, partial, hostile and huge files, atomicity, what restore must not overwrite, daily snapshot and `BACKUP_DAYS`, guides and photos in backups, Excel export (formula-like text, role limits).
- [x] **H10. Client data transfer** (`ui`): every `StockContext` mutation: request matches the optimistic state, failure → toast and reload, fast repeats and ordering, poll overwriting a pending edit, two devices editing, 401 mid-edit, offline, unsaved typing.
- [x] **H11. Data left on the device**: what stays after logout or a role switch (memory, `localStorage`, HTTP cache), shared phone, member look/language, rendering of user text (XSS in names, notes, guides).

## C. Functions

- [x] **H12. Setup**: items, groups, locations, stock cards order, settings, names per language, delete effects on past data.
- [x] **H13. Stock**: records, departures, counts, `createStockMath`, carry-over, shortages, pruning, `HISTORY_DAYS`, day change and time zone, client and server giving the same totals.
- [x] **H14. Checklist**: tasks, groups, repeats, edits from a date, ticks and instruction lines, notes, past days.
- [x] **H15. Rooms and cleaning**: rooms, units, unit groups, types, statuses, notes, cleanings (dates, history, clear), thresholds, deletes that others reference.
- [x] **H16. Dispatcher**: members, templates, day tasks, assign/move/order, cleaning rooms, day templates, copy to next day, schedule, levels, points and stars.
- [x] **H17. My day** (member): own tasks only, done/undo, cleaning, notes, score and levels, guide reads, look.
- [x] **H18. Guides**: guides, topics, order, photo upload (type sniffing, size, decompression, orphans), marks, read state, links from tasks.
- [x] **H19. Client by role** (`ui`, `i18n`): each page per role and member: redirects, hidden controls match the server, empty, loading and error states, language switch, lazy page load failure.

## D. Operations and gate

- [x] **H20. Config and deploy** (read and test only; never run docker or `deploy.sh`): env validation, unsafe defaults in production, `Dockerfile`, compose, `deploy.sh` backup and rollback, health check, build info, `npm audit`.
- [x] **H21. Gate**: re-check every fixed issue's test, no `it.fails` left without an open issue, `docs/behaviour.md` "Known weak spots" updated, coverage files have no unchecked points without a reason.
