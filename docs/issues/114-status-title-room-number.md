# 114 — Status tab: the header title names the opened room

| Type   | Severity | Area      | Size | Status | Depends on | Reported        |
| ------ | -------- | --------- | ---- | ------ | ---------- | --------------- |
| change | P2       | ui · i18n | S    | fixed  | 109, 113   | user 2026-12-28 |

**Kickoff:** `Fix issue 114 (docs/issues/114-status-title-room-number.md) using the fix-issue skill.`

## Problem / request

> «302 - отлично, сделай так же со статусами.»

The Inspection title "Inspection: 302" (109, on phones in the header since 113) is wanted on the Status tab
too. This replaces 109's "Status keeps the plain title".

## Evidence

- `client/src/pages/Rooms.tsx`, `pages/rooms/StatusTab.tsx` (opened room card), `rooms.titleOfRoom` in i18n

## Expected

- While a room card is open on Status, the title reads "<Status tab name>: <number>" (en "Status: 302"),
  desktop header and phone header. Closed → "Room statuses". Inspection unchanged.

## Plan

1. ui (skill `ui`) + i18n (skill `i18n`): reuse 109's mechanism and format.

## Tests first

- `client/src/pages/Rooms.test.tsx`: "Status' title names the opened room" (update the 109 case)

## Files likely touched

- `client/src/pages/{Rooms.tsx,rooms/StatusTab.tsx}`, `client/src/i18n/*`, `Rooms.test.tsx`

## Docs to update

`docs/behaviour.md` (`/rooms`).

## Manual check

Status: press a room chip, then close the card; phone and desktop.

## Resolution

`StatusTab` reports the opened room through `onOpenRoom`, as `Inspection` does; `Rooms` shows it on both tabs.
`rooms.titleOfRoom` now takes the tab name (en "Status: 302", ru "Статус: 302"). `docs/behaviour.md` updated.
Test: the 109 case in `Rooms.test.tsx` (phone, desktop) now covers Status; seen failing first.
