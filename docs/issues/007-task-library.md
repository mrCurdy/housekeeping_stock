# 007 — Task library column (task generator/editor)

| Type    | Severity | Area | Size | Status | Depends on | Reported        |
| ------- | -------- | ---- | ---- | ------ | ---------- | --------------- |
| feature | P1       | ui   | M    | fixed  | 006        | user 2026-12-02 |

**Kickoff:** `Fix issue 007 (docs/issues/007-task-library.md) using the fix-issue skill.`

## Problem / request

Stage "Team". Shared decisions for the whole stage: `docs/issues/001-team-rules-and-types.md` → "Stage decisions"; read that section first. UI rules: `ui` + `i18n` skills (all text en/et/ru, semantic colour tokens, no new libraries). The admin keeps a library of all possible tasks (left column of the Plan tab): title, short
description, time in minutes, game points (suggested from the time) and regular/special (special = ⭐).
Example: "Room check-in cleaning", 35 min; "Reception cleaning", 15 min.

## Evidence

- Plan tab frame from 006 (`pages/Team.tsx`); `/team/templates` routes (004); `suggestPoints` (001).
- Form/dialog patterns: `components/ui/` (`Dialog`, inputs), `pages/settings/RoomDialog`.

## Expected

- Library column: cards in order (title, "35 min", "35 pts", ⭐ when special, description in one muted line), "New task" button,
  ✎ edit, delete (confirm). Reorder by drag inside the column (HTML5 DnD) **and** ↑/↓ buttons in the edit dialog.
- Dialog: title, short description, minutes (number), special toggle, points. Points follow `suggestPoints(minutes, special)`
  until the admin types their own; a "Suggested: 53" hint and a reset link.
- Each card is `draggable` with `dataTransfer` type `application/x-team-template` = id (008 uses it).
- `teamMutations`: `addTemplate`, `editTemplate`, `removeTemplate`, `moveTemplate`.

## Plan

1. `pages/team/Library.tsx` + `TemplateDialog.tsx`; mutations; texts (en/et/ru).

## Tests first

- `client/src/pages/team/Library.test.tsx`: "points follow minutes until edited; special adds 50 %";
  "create sends POST /team/templates with the fields"; "edit and delete (confirm) send PATCH/DELETE"; "empty state".

## Files likely touched

- `client/src/pages/team/{Library,TemplateDialog}.tsx`, `pages/Team.tsx`, `context/stock/mutations.ts`, `i18n/*`

## Docs to update

`ui` skill "Page files"; `docs/structure.md`; `docs/behaviour.md` `/team` Plan tab.

## Manual check

Desktop, admin: create "Room check-in cleaning" 35 min (points 35), "Reception cleaning" 15 min, a special "Deep clean
spa" 60 min (points 90, ⭐); override points; edit; delete; reorder.

## Resolution

`pages/team/Library.tsx` (the left Plan column: cards in order with title + ⭐, "N min", "N pts", one muted
description line; New task, ✎ Edit, Delete with confirm; HTML5 `draggable` cards carrying
`application/x-team-template` = id (exported `TEMPLATE_DRAG`), drop on a card reorders) and
`TemplateDialog.tsx` (title, description, minutes, points, special switch; points follow
`suggestPoints` until typed, then "Suggested: N" + "Use suggested"; ↑/↓ in edit mode). `PlanBoard`
renders `Library` in place of the empty column. `teamMutations`: `addTemplate` (awaits, throws so the
dialog shows the error), `editTemplate`, `removeTemplate`, `moveTemplate` (optimistic). Texts
`team.library.*` in en/et/ru.

Tests: `client/src/pages/team/Library.test.tsx` (5: empty state; cards in order + draggable; points
follow minutes until edited, special +50 %; create POST body; edit PATCH + delete confirm DELETE), all
failed first (no "New task" button).

Decisions: delete is optimistic (the server never refuses it); the edit dialog sends all fields in
the PATCH.
