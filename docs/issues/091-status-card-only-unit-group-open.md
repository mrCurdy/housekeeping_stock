# 091 — Status room card: only the pressed unit's group open

| Type    | Severity | Area | Size | Status | Depends on | Reported        |
| ------- | -------- | ---- | ---- | ------ | ---------- | --------------- |
| feature | P2       | ui   | S    | fixed  | 087, 090   | user 2026-12-25 |

**Kickoff:** `Fix issue 091 (docs/issues/091-status-card-only-unit-group-open.md) using the fix-issue skill.`

## Problem / request

When a room chip is pressed on Status (090), the room card opens with every unit group expanded.
The admin wants the card to open with all groups folded except the group that contains the pressed
unit.

## Evidence

- `client/src/pages/rooms/RoomCard.tsx:42`: `collapsed` starts as an empty set (all groups open), per card instance.
- `client/src/pages/rooms/RoomCard.tsx:145`: `open = !many || !collapsed.has(group.id)`.
- `client/src/pages/rooms/StatusTab.tsx:106`: `<RoomCard key={openRoom.id} …>`; the key is the room only, so pressing another chip of the same room keeps the old fold state.

## Expected

- Press a chip of unit U in room R on Status → the card opens with only U's group expanded; the other groups are folded (heading and "name · count" still shown).
- Pressing another chip of the same room (another unit) → the card re-opens with that unit's group expanded, the rest folded.
- Pressing a chip of another room → the same rule for that room.
- A single group: no toggle, nothing folded (as now).
- Inspection's cards and compact cards: unchanged (all groups open by default).
- The fold state is not remembered beyond the card.

## Plan

1. client only; no shared, server or db change.
2. `RoomCard.tsx`: optional prop `focusUnitId`; the initial `collapsed` set = every group id except the group that contains `focusUnitId` (only when there are 2+ groups).
3. `StatusTab.tsx`: key the card by room and unit (`key={`${room.id}:${unit.id}`}`) so a new chip press resets the fold state; pass `focusUnitId` = the pressed unit.
4. Skill `ui`; `docs/behaviour.md` (Status section: card opens with the pressed unit's group only).

## Tests first

- `client/src/pages/rooms/RoomCard.test.tsx`: "focusUnitId opens only that unit's group; the other groups are folded".
- `client/src/pages/rooms/StatusTab.test.tsx`: "pressing a chip of another unit in the same room re-folds to that unit's group".
- `client/src/pages/rooms/StatusTab.test.tsx`: "a single-group room shows no toggle when opened from a chip".

## Files likely touched

- `client/src/pages/rooms/RoomCard.tsx`, `client/src/pages/rooms/StatusTab.tsx`
- `client/src/pages/rooms/RoomCard.test.tsx`, `client/src/pages/rooms/StatusTab.test.tsx`
- `docs/behaviour.md`

## Docs to update

`docs/behaviour.md` ("`/rooms` Room statuses", Status card) · skill `ui` only if a pattern note is needed.

## Manual check

Admin, Rooms → Status: press a chip of a unit in a room with 2+ groups → the card shows only that unit's group open; the others folded (name · count). Press another chip of the same room → that unit's group opens, the rest fold. Inspection cards still open with all groups.

## Resolution

- `RoomCard` takes `focusUnitId`: it starts with every other unit group folded (nothing folded if the unit isn't found or there is one group).
- `StatusTab` keys the card by room and unit and passes the pressed unit.
- Tests: one in `RoomCard.test.tsx`, two in `StatusTab.test.tsx`. No differences from the plan.
