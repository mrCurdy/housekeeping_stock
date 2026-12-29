# 095 — Aurora: harmonious status colours, room chips and tiles in the theme's style

| Type   | Severity | Area | Size | Status | Depends on | Reported        |
| ------ | -------- | ---- | ---- | ------ | ---------- | --------------- |
| change | P2       | ui   | M    | fixed  | 093, 094   | user 2026-12-28 |

**Kickoff:** `Fix issue 095 (docs/issues/095-aurora-status-palette-room-chips.md) using the fix-issue skill.`

## Problem / request

> «чуть изменил элементы с номерами комнат лучше под стиль и подобрал палитру цветов статусов по стилю,
> что бы было гармонично»

Only in Aurora. Screenshots (desktop, admin, Aurora): /rooms Status: room chips are pills with a thick left
status stripe that turns into an odd crescent, on a muddy soft fill. /cleaning: white rounded-square tiles
with a hard saturated red/yellow/green outline and number. Look: docs/example.webp priority chips (soft
pastel fill, thin same-hue border, coloured text) and tags.

## Evidence

- `client/src/styles/index.css:164` aurora block has no `--status-*`, so it gets the light defaults
- `client/src/pages/rooms/StatusUnitCard.tsx` and siblings: room chips; `RoomCard.tsx:204`, `RoomTile.tsx:58`
- `client/src/pages/cleaning/CleaningTile.tsx:39` status border + text; `lib/roomColors.ts` classes

## Expected

- Aurora sets all 10 `--status-*` and `-soft` tokens (and `success|warning|danger|info` + `-soft` to match):
  one family of similar lightness/chroma that fits peach/lilac/lime, the 10 still clearly distinct,
  red/yellow/green unmistakable. Status colour as text on white and on its soft fill ≥ 4.5:1.
- Room chips (Status tab): no thick stripe; soft status fill with a thin status border, full pill;
  selected chip still ringed. Room rows/tiles with a stripe elsewhere in Rooms must not show the crescent.
- Cleaning tiles: soft status fill, softer thin border, number and days readable.
- Light and dark unchanged.

## Plan

1. ui (skill `ui`): tokens in the aurora block; `aurora:` classes on the chips and tiles (semantic tokens only).

## Tests first

- none meaningful in jsdom (CSS only): existing tests stay green.

## Files likely touched

- `client/src/styles/index.css`, `client/src/pages/rooms/{StatusUnitCard,RoomCard,RoomTile}.tsx`,
  `client/src/pages/cleaning/CleaningTile.tsx`

## Docs to update

Skill `ui` if a new pattern appears, else none.

## Manual check

Aurora: /rooms Status and Inspection, /cleaning, status menu; phone; light and dark as before.

## Resolution

- Aurora token block sets its own 10 status colours + soft, and success/warning/danger/info (contrast computed: >= 4.5:1).
- New `tint` / `auroraText` / `auroraSoft` in `ROOM_COLOR_CLASSES`, used by Status chips, RoomCard unit rows and cleaning tiles.
- `RoomTile` has no stripe, so it only picks up the new tokens. Yellow is a dark gold as text (contrast).
- `roomColors.test.ts` now expects three token blocks. Light and dark unchanged.
