# 015 — Live progress on the admin's Team board (next stage)

| Type    | Severity | Area        | Size | Status            | Depends on    | Reported        |
| ------- | -------- | ----------- | ---- | ----------------- | ------------- | --------------- |
| feature | P2       | server · ui | M    | open (next stage) | 008, 010, 011 | user 2026-12-02 |

**Kickoff:** `Fix issue 015 (docs/issues/015-live-progress-on-team-board.md) using the fix-issue skill.`

## Problem / request

Stage "Team" follow-up, **not part of the 001–014 batch**. Shared decisions: `docs/issues/001-team-rules-and-types.md`
→ "Stage decisions".

The user: "real time update of the progress on the admin's dashboard". When a player taps Done/Undo on My day, the
admin's Plan board (member column done %, ✓ on the card, level badge) should update within a second or two,
not on the next 15 s poll.

## Evidence

- `client/src/context/StockContext.tsx:61` `POLL_MS = 15_000`, `:105` `setInterval(refresh, POLL_MS)`: reloads the whole `/data`.
- CLAUDE.md: Socket.io was left out on purpose; no new library (sockets) without asking.
- Done/undo routes: `PUT /me/tasks/:id/done` (005), admin `PUT /team/days/:date/tasks/:id/done` (004).
- Deployed behind Nginx Proxy Manager (`docker-compose.npm.yml`): a streaming response needs buffering off.

## Expected

- Proposed (no new library): **Server-Sent Events**. `GET /team/events` (`allow('team')`) keeps a
  `text/event-stream` open (`X-Accel-Buffering: no`, heartbeat comment every 25 s). After any team change
  commits (done/undo, assign, move, schedule), the server sends `event: team` with `{ date, taskId?, memberId? }`
  (or the changed task), from a small in-process emitter fed by the team routes.
- Client: while the Team page is open, an `EventSource` triggers a team refresh (or patches the one task) for the
  shown day; on error it falls back to the normal 15 s poll and reconnects (EventSource does this itself).
- A small "live" dot on the board header (green when connected, muted when polling).
- Decision for the user when this stage starts: SSE (recommended, no library) vs a faster poll (e.g. 3 s) of a light
  `GET /team/days/:date/progress` endpoint.

## Plan

1. Ask the user SSE vs fast poll (above).
2. Emitter in `server/src/lib/`, called after team writes; route with guard.
3. Client hook `useTeamEvents` on `pages/Team.tsx`.
4. Docs: deploy note for proxy buffering.

## Tests first

- `server/tests/team.events.test.ts`: "admin receives a team event after a member marks a task done";
  "housekeeper/reception → 403 on /team/events".
- `client/src/pages/team/Board.test.tsx`: "an event for the shown day refreshes the member column" (stub EventSource).

## Files likely touched

- `server/src/lib/teamEvents.ts`, `server/src/routes/{team,me}.ts`, `client/src/pages/Team.tsx`, `pages/team/useTeamEvents.ts`, `i18n/*`

## Docs to update

`docs/structure.md` (route, files), `docs/behaviour.md` Team (live updates), README/deploy note (proxy buffering), `auth` skill (route guard).

## Manual check

Desktop admin board + phone as Anna side by side: tap Done → the board updates within ~2 s; stop the server briefly →
dot goes muted, comes back on restart.

## Resolution

_(filled by the fixer)_
