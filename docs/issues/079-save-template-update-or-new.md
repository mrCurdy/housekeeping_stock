# 079 — "Save as template" on a changed templated day: update it or save as new

| Type    | Severity | Area             | Size | Status | Depends on | Reported        |
| ------- | -------- | ---------------- | ---- | ------ | ---------- | --------------- |
| feature | P2       | shared · ui · i18n | M  | fixed  | –          | user 2026-12-06 |

**Kickoff:** `Fix issue 079 (docs/issues/079-save-template-update-or-new.md) using the fix-issue skill.`

## Problem / request

> "if template is open, but tasks or order are adjusted, 'Save as template' should offer to rewrite same template or create new"

Dispatcher → Plan → Day header. Today "Save as template" always opens the new-name dialog; overwriting is
hidden in the footer's Edit → "Update from this day" (with a confirm).

## Decision (dispatcher)

- "Changed" = the day's tasks in Day order, mapped with `toDayTemplateTask`, differ from the chosen
  template's `tasks` (any field or order). Pure helper in `shared/src/team.ts`, e.g.
  `dayMatchesTemplate(tasks, template)`, built the same way the server builds it (`server/src/db/sqlite/team.ts:271`).
- Day has a chosen template (`dayTemplateOf[date]`) **and** it's changed → the "Save as template" dialog shows a line
  "This day differs from ‘Name’." and footer: Cancel · "Update ‘Name’" (outline) · "Save as new" (primary, uses the name field,
  empty by default). Update = `editDayTemplate(id, { fromDate: date })` + the existing `tx.updated` toast, no extra confirm.
- No chosen template, or unchanged → the dialog as now. The footer Edit → "Update from this day" stays.
- New strings (differs line, "Update ‘Name’", "Save as new") in en/et/ru.

## Evidence

- `client/src/pages/team/DayColumn.tsx:63` (`chosen`), `:210-212` (dialog; save mode passes no template).
- `client/src/pages/team/DayTemplateDialog.tsx:47-66`: submit (new) and `update` (fromDate, confirm).
- `shared/src/team.ts:167-186`: `DayTemplateTask`, `toDayTemplateTask`.

## Tests first

- `shared/src/team.test.ts`: "dayMatchesTemplate: same tasks in order → true; reordered, added, removed or edited minutes → false"
- `client/src/pages/team/Board.test.tsx` (or the Day templates test file):
  - "Save as template on a changed templated day offers Update ‘Name’ and Save as new; Update overwrites it"
  - "Save as new creates a second template and the day now shows it"
  - "an unchanged templated day / a day without template shows the plain name dialog"

## Files likely touched

`shared/src/team.ts` (+ test), `DayTemplateDialog.tsx`, `DayColumn.tsx`, `client/src/i18n/{en,et,ru}.ts`, tests.

## Docs to update

`docs/behaviour.md` Plan → Day templates sentence.

## Manual check

Plan: choose a template, reorder or add a task, "Save as template" → Update ‘Name’ (template reapplied elsewhere shows the new order)
/ Save as new with a name; on an untouched templated day the plain dialog shows.

## Resolution

`dayMatchesTemplate(tasks, template)` in `shared/src/team.ts`. `DayColumn` passes `differsFrom` (the chosen template,
when the day's `all` tasks differ) to `DayTemplateDialog` in save mode: a "differs" line, outline "Update ‘Name’"
(`fromDate`, `updated` toast, no confirm) and primary "Save as new". Otherwise the plain dialog. en/et/ru strings.
Tests: 2 in `shared/src/team.test.ts`, 4 in `Board.test.tsx` (failed first). Docs: behaviour.md Day templates.
