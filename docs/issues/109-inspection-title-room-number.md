# 109 — Inspection: the header title names the opened room

| Type   | Severity | Area      | Size | Status | Depends on | Reported        |
| ------ | -------- | --------- | ---- | ------ | ---------- | --------------- |
| change | P2       | ui · i18n | S    | fixed  | 107        | user 2026-12-28 |

**Kickoff:** `Fix issue 109 (docs/issues/109-inspection-title-room-number.md) using the fix-issue skill.`

## Problem / request

> «когда открываешь карточку комнаты, название room statuses менялось на room status 302» · «это только в
> inspection»

302 is an example: the opened room's number.

Decision: the user then asked for «Inspection: 302» instead of "Room status 302".

## Evidence

- `client/src/components/layout/AppShell.tsx` `PageHeader`: desktop h1 portalled into the header, phone h1
  in the page
- `client/src/pages/rooms/Inspection.tsx:40-60` `openId` / `openRoom`

## Expected

- Inspection only: while a room card is open (compact tile, desktop split, also its auto-opened first room)
  the title reads "Inspection: <number>" (et/ru: the Inspection tab's own name, then ": <number>"); closed, filtered away or in the full
  cards list → "Room statuses".
- Status tab (its opened card too) keeps "Room statuses". Desktop header and phone h1 both.

## Plan

1. ui (skill `ui`): pass the title from the Rooms page / Inspection to `PageHeader`.
2. i18n (skill `i18n`): `rooms.titleOfRoom(number)` = "<Inspection tab name>: <number>" in en/et/ru.

## Tests first

- `client/src/pages/Rooms.test.tsx`: "Inspection's title names the opened room; Status keeps the plain one"

## Files likely touched

- `client/src/pages/{Rooms.tsx,rooms/Inspection.tsx}`, `client/src/i18n/{en,et,ru}.ts`, `Rooms.test.tsx`

## Docs to update

`docs/behaviour.md` (`/rooms`).

## Manual check

Phone: open and close a tile; desktop: pick rooms; switch to Status; et and ru.

## Resolution

`Inspection` reports the open room's number (`onOpenRoom`, none in the full cards list) to `Rooms.tsx`,
which titles the page with `rooms.titleOfRoom` in en/et/ru while the Inspection tab is shown.
Test: `Rooms.test.tsx` "Inspection's title names the opened room; Status keeps the plain one" (phone, desktop).
