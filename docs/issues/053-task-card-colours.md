# 053 — Colour for library tasks, shown on their board cards

| Type    | Severity | Area                             | Size | Status | Depends on | Reported        |
| ------- | -------- | -------------------------------- | ---- | ------ | ---------- | --------------- |
| feature | P2       | shared · db · server · ui · i18n | M    | fixed  | –          | user 2026-12-02 |

**Kickoff:** `Fix issue 053 (docs/issues/053-task-card-colours.md) using the fix-issue skill.`

## Problem / request

> "add color pick for cards. So admin can visually group them."

Admin, Team → Plan. (The employee colours are #054.)

## Decisions (dispatcher; the user may change them before the go)

- The colour belongs to the **library task** (template); every copy on any day shows it. Optional (none = today's look).
- Palette: the existing room colours `ROOM_COLORS` (`shared/src/types.ts:182`, `--status-*` / `-soft` tokens), so dark mode works.
- Shown on board cards (library card, Day cards, employee cards) as a coloured left stripe + soft tint. Not on My day.

## Evidence

- `shared/src/team.ts` `TeamTemplate` (no colour); `templatePatchSchema` + `PATCH /team/templates/:id` (`server/src/routes/team.ts:111`).
- `client/src/pages/team/TemplateDialog.tsx`: the task editor (where the picker goes).
- `client/src/pages/team/TaskCard.tsx`: card `<li>` classes.

## Expected

- Task editor: a row of colour swatches + "No colour"; saved with the task.
- Cards of that task show its colour; changing it updates all of them. Old backups without colour still restore.

## Plan

1. `shared`: `color?: RoomColor` on `TeamTemplate`, its zod schemas; `normalizeStockData` drops empty.
2. `sqlite-db`: new migration (`team_templates.color` TEXT NULL); read/write/import/export.
3. Route: existing template create/patch accept it (`allow('team')` already).
4. `ui`: swatch picker in `TemplateDialog` (reuse the room colour picker if there is one: `grep -rn ROOM_COLORS client/src`); stripe + tint in `TaskCard` and the library card. `i18n`: "Colour", "No colour".

## Tests first

- `server/tests/team.colors.test.ts`: "a template keeps its colour", "an invalid colour → 400".
- `client/src/pages/team/Board.test.tsx`: "a coloured task's Day card shows its colour".

## Files likely touched

- `shared/src/{team.ts,schemas.ts}`, `server/src/db/sqlite/{team.ts,migrations.ts,rows.ts}`, `client/src/pages/team/{TemplateDialog,TaskCard,Library}.tsx`, `client/src/i18n/*.ts`, tests.

## Docs to update

`docs/behaviour.md` (Team: library, cards; data model) · `docs/structure.md` if files are added.

## Manual check

Library: give Room check-in green, Corridor vacuum blue → their cards in Day and on employees show the colour; light and dark mode.

## Resolution

- `color?: RoomColor` on `TaskTemplate` (create/patch schemas; patch `color: null` clears; restore drops invalid). Migration 19 `team_templates.color`; day copies don't store it.
- Reusable `components/ui/ColorSwatches.tsx` (radio row + "No colour") in `TemplateDialog`; `ROOM_COLOR_CLASSES` gained `stripe`.
- Library card and `TaskCard` (Day + member cards) show `border-l-4` stripe + soft tint, read live from the template; a done group keeps its green.
- Tests: `server/tests/team.colors.test.ts` (keep/patch/clear, 400, restore), `Board.test.tsx` "a coloured task's Day card shows its colour", `ui.test.tsx` ColorSwatches.
