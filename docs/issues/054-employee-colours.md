# 054 — Colour per employee on the admin board (tabs and grey cards)

| Type    | Severity | Area                             | Size | Status | Depends on | Reported        |
| ------- | -------- | -------------------------------- | ---- | ------ | ---------- | --------------- |
| feature | P2       | shared · db · server · ui · i18n | M    | hold   | 053        | user 2026-12-02 |

**On hold:** the user asked to log it and do it later; dispatch only on their go.

**Kickoff:** `Fix issue 054 (docs/issues/054-employee-colours.md) using the fix-issue skill.`

## Problem / request

> "Also add color pick for employees, only for admin UI, so different employee tabs has different colors, and gray tasks also applyes them according to assigned employees"

Admin, Team. Separate from the colours a member picks for their own app (#014) and the fireworks colours.

## Decisions (dispatcher; the user may change them before the go)

- Admin sets it in Team → Profiles (the member's row/dialog). Optional. Same palette as #053 (`ROOM_COLORS`). Never shown on the member's own UI.
- Employee tab label on Plan: a coloured dot/underline + soft tint when active.
- The grey Day card "Room cleaning ×3 · Maria" (`DayColumn.tsx:116`) gets Maria's colour (stripe or tinted name) while staying muted.
- Stays visible together with the task colour of #053 (task = stripe, employee = tab/grey-card name chip); the fixer keeps both readable.

## Evidence

- `shared/src/team.ts:93` `TeamMember` (no admin colour); `memberPatchSchema`, `PATCH /team/members/:id` (`server/src/routes/team.ts:74`).
- `client/src/pages/team/MemberTabs.tsx` (tabs), `DayColumn.tsx:116-127` (grey card), `Profiles.tsx` (member settings).
- `GET /data` sends `team` only to admin; `/me` must not need it.

## Expected

- Profiles: swatches + "No colour" per member, saved at once.
- Plan: Maria's tab and her grey cards in Maria's colour, Anna's in Anna's.

## Plan

1. `shared`: `color?: RoomColor` on `TeamMember` + schemas (`normalizeStockData` drops empty).
2. `sqlite-db`: new migration `team_members.color`.
3. Route: member patch accepts it (`allow('team')`).
4. `ui`: picker in Profiles (reuse #053's swatch component), colour on `MemberTabs` and grey cards. `i18n`: "Board colour".

## Tests first

- `server/tests/team.colors.test.ts`: "a member keeps the admin's board colour"; `/me/day` payload has no `color`.
- `client/src/pages/team/Board.test.tsx`: "Maria's tab and grey card use her colour".

## Files likely touched

- `shared/src/{team.ts,schemas.ts}`, `server/src/db/sqlite/{team.ts,migrations.ts,rows.ts}`, `client/src/pages/team/{Profiles,MemberTabs,DayColumn}.tsx`, `client/src/i18n/*.ts`, tests.

## Docs to update

`docs/behaviour.md` (Team: Profiles, Plan; data model).

## Manual check

Profiles: Maria pink, Anna blue → Plan tabs coloured; assign tasks → grey Day cards in their colours; phone as Maria shows nothing new. Light and dark.

## Resolution

_(filled by the fixer)_
