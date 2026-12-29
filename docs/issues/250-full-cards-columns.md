# 250 — Full room cards break unit names letter by letter

| Type | Severity | Area | Size | Status | Depends on | Reported        |
| ---- | -------- | ---- | ---- | ------ | ---------- | --------------- |
| bug  | P2       | ui   | S    | fixed  | –          | user 2026-12-28 |

**Kickoff:** `Fix issue 250 (docs/issues/250-full-cards-columns.md) using the fix-issue skill.`

## Problem

Inspection, "Full cards" (the default below 1024 px): unit names show one letter per line at 768 px
and break mid-word at 900 px. On a 390 px phone "Кондиционирование" breaks too.

## Evidence

- `pages/rooms/Inspection.tsx`: `grid-cols-1 sm:grid-cols-2 xl:grid-cols-3`, by window width.
- `pages/rooms/RoomCard.tsx`: the status select is a fixed `w-40`, the name is `min-w-0`.

## Expected

- A column is added only when every card gets at least 28rem (448 px, as beside a list, #248).
- Names wrap between words at all widths; where the longest word does not fit beside the select,
  the select goes below the name. Phones are otherwise unchanged.

## Tests first

- The full cards grid has the 28rem columns (`Rooms.test.tsx`); a unit row wraps and its name is
  not shrunk below its longest word (`RoomCard.test.tsx`).

## Manual check

Rooms, Inspection, Full cards, Russian, at 390, 768, 900 and 1440 px: names wrap between words only.

## Resolution

The full cards grid adds a column only when each gets 28rem (`auto-fill`, `Inspection.tsx`): one
column up to about 1100 px of window, two at 1440. In `RoomCard` the name keeps its longest word and
the status select wraps below it where there is no room. Status needed no change. Tests:
`Rooms.test.tsx`, `RoomCard.test.tsx`. Screenshots at 360–1440 px: no overflow.
