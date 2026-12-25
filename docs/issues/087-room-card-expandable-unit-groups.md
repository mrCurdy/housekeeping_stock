# 087 — Room card: unit groups expandable

| Type   | Severity | Area | Size | Status | Depends on | Reported        |
| ------ | -------- | ---- | ---- | ------ | ---------- | --------------- |
| change | P2       | ui   | S    | fixed  | –          | user 2026-12-25 |

**Kickoff:** `Fix issue 087 (docs/issues/087-room-card-expandable-unit-groups.md) using the fix-issue skill.`

## Problem / request

Inside a room card on the Inspection tab, the admin wants each unit group (the group heading with
its units) to be expandable and collapsible, so long cards can be folded to the groups needed.

## Evidence

- `client/src/pages/rooms/RoomCard.tsx:200`: `unitGroups.map(...)` renders a `<section>` per group with an `<h4>` heading (only when there are several groups) and the unit list.
- `client/src/pages/rooms/RoomCard.tsx:20`: the card is shared by the Inspection list and compact mode; no state yet.

## Expected

- With more than one group: the group heading is a button with a chevron and `aria-expanded`;
  press → the group's units hide; press again → they show. The heading stays visible when collapsed.
- Default: all groups expanded (as today). State lives in the card only (not remembered, not stored).
- A single group (no heading today): no toggle.
- Collapsed group shows its unit count next to the name ("Floor 2 · 4").

## Plan

1. client only (`RoomCard.tsx`): `useState<Set<string>>` of collapsed group ids inside the card.
2. Heading → `<button type="button" aria-expanded aria-controls>` with `ChevronDown` (rotates when collapsed) from lucide-react; wrap the list with `id` and `hidden` when collapsed.
3. i18n: aria label text for expand/collapse ("Expand group" / "Collapse group" style) in en/et/ru (skill `i18n`).
4. Semantic tokens only (`text-fg-muted`, `focus-ring`).

## Tests first

- `client/src/pages/rooms/RoomCard.test.tsx` (new): "unit groups collapse and expand from their heading" (aria-expanded flips, units hidden/visible).
- `client/src/pages/rooms/RoomCard.test.tsx`: "a single group has no toggle".
- `client/src/pages/rooms/RoomCard.test.tsx`: "the collapsed group keeps its name and unit count".

## Files likely touched

- `client/src/pages/rooms/RoomCard.tsx`
- `client/src/pages/rooms/RoomCard.test.tsx` (new)
- `client/src/i18n/*` (en/et/ru, where the rooms texts live)

## Docs to update

`docs/behaviour.md` (section `/rooms` "Inspection" card) · or "none" for structure.md (no new file besides the test).

## Manual check

Inspection → open a room with two or more groups: tap a group heading → its units fold; tap again → back. Works in full cards and in the opened compact card. Et/ru labels present. Dark mode fine.

## Resolution

`RoomCard.tsx`: with several groups the heading is a button (chevron, `aria-expanded`/`aria-controls`) that hides the group's list; collapsed headings show the unit count. State is per card.
Texts `rooms.collapseGroup` / `rooms.expandGroup` in en/et/ru; the collapsed aria-label also carries the count.
Tests: new `RoomCard.test.tsx` (3).
