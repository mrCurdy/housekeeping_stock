# 003 — Member profiles and personal PIN login (server)

| Type    | Severity | Area | Size | Status | Depends on | Reported        |
| ------- | -------- | ---- | ---- | ------ | ---------- | --------------- |
| feature | P1       | auth | M    | fixed  | 002        | user 2026-12-02 |

**Kickoff:** `Fix issue 003 (docs/issues/003-member-profiles-and-login.md) using the fix-issue skill.`

## Problem / request

Stage "Team" (personal housekeeper profiles, task game, planning board, schedule). Shared decisions for the whole stage are in `docs/issues/001-team-rules-and-types.md` → "Stage decisions"; read that section first. The admin creates one profile per housekeeper with a unique 4-digit PIN. Logging in with
it starts a `housekeeper` session that also knows the member, so My day (later) can greet them
and show their own tasks.

## Evidence

- `server/src/routes/auth.ts:39` `POST /auth/login` (rate limit, role PINs), `:55` `GET /auth/me` → `{ role }`.
- `server/src/auth/pins.ts` (scrypt), `sessions.ts` (SHA-256 tokens), `middleware.ts` (`session` → `req.role`).
- `server/src/db/sqlite/auth.ts`: `pins`, `sessions(token_hash, role, link_id, created_at)`; QR `link_id` pattern for "delete these sessions".
- `PUT /auth/pins` rejects a PIN another role has (`pinTakenBy`).

## Expected

- Migration 12: `member_pins(member_id PK, hash)`, `sessions.member_id` (NULL). Not in backups (auth storage).
- `POST /auth/login`: role PINs first, then PINs of **non-archived** members → session `role: 'housekeeper'`, `member_id`. Same limiter.
- `GET /auth/me` → `{ role, member?: { id, name } }` (name read live, so a rename shows).
  `session` middleware sets `req.memberId`; a session whose member is archived or deleted → 401 (treated as logged out).
- Routes `/team/members` (mounted with `allow('team')` in `app.ts`):
  `POST { name, pin }` → 201 member; `PATCH /:id { name?, archived? }` (archiving deletes the member's sessions);
  `PUT /:id/pin { pin }` (deletes their sessions); `DELETE /:id` → 204, 409 `notEmpty` with history; also deletes pin + sessions + schedule.
  `PUT /team/members/order { ids }`.
- PIN uniqueness across role PINs **and** all members' PINs (archived included): 400 with `details` naming who has it
  (`pinTakenBy: 'admin' | 'housekeeper' | 'reception' | 'member'`). `PUT /auth/pins` also refuses a member's PIN.
- Changing the shared housekeeper PIN doesn't log members out (only `member_id IS NULL` and `link_id IS NULL` sessions).

## Plan

1. `auth` + `sqlite-db` skills. Migration 12; `db.auth` methods for member pins/sessions.
2. Login + `/me` + middleware `req.memberId` (extend the Express request type where `role` is declared).
3. `server/src/routes/team.ts` (new router, members part only), mounted `api.use('/team', allow('team'), teamRouter(ctx))`.
4. Add the member routes to the `adminOnly` list in `tests/auth.test.ts`.
5. No client change (010 reads `member`).

## Tests first

- `server/tests/team.members.test.ts`: "admin creates a member, login with its PIN → /me has role housekeeper and member";
  "member PIN equal to a role PIN or another member's → 400"; "PUT /auth/pins with a member's PIN → 400";
  "archive logs the member out and their PIN no longer logs in"; "PIN change logs them out";
  "delete with day tasks → 409, without → 204"; "housekeeper PIN change keeps member sessions";
  "reception and housekeeper get 403 on /team/members".

## Files likely touched

- `server/src/db/sqlite/{migrations,auth}.ts`, `server/src/db/types.ts`, `server/src/auth/*`, `server/src/routes/{auth,team}.ts`, `server/src/app.ts`, `server/tests/auth.test.ts`

## Docs to update

`auth` skill (member sessions, uniqueness, archive); `sqlite-db` skill (migration 12); `docs/structure.md` API routes (`/team/members`, `/auth/me`).

## Manual check

Nothing visible yet (API only).

## Resolution

- Migration 12: `member_pins(member_id PK, hash)`, `sessions.member_id`. `db.auth`: `createSession(…, memberId?)`,
  `session(hash)` (replaces `sessionRole`; joins `team_members`, so an archived/deleted member → null → 401, name read live),
  `memberPins`, `setMemberPinHash`, `deleteMemberSessions`, `deleteMemberAuth`; `deleteSessions` now also skips member sessions.
  `db.team`: `member(id)` (read) and `orderMembers(ids)`.
- `auth/pins.ts`: `memberForPin` (non-archived only), `pinTakenBy` now checks members too (archived included) and returns
  `PinRole | 'member'`, `assertPinFree` → 400 with `details.pinTakenBy` (also on `PUT /auth/pins`).
- Login tries role PINs, then member PINs (same limiter); `session` middleware sets `req.memberId`; `/auth/me` → `{ role, member? }`.
- New `routes/team.ts` (members only), mounted `api.use('/team', allow('team'), …)`. Added `memberPinSchema` in shared.
- Tests: `server/tests/team.members.test.ts` (9 cases, all failed with 404 first), member routes added to `adminOnly` in `auth.test.ts`.
- Differs from plan: login answers `{ role: 'housekeeper' }` for a member (member only via `/me`); a PIN whose member row
  vanished (e.g. after a restore) stays "taken" but can't log in.
