# 066 — Day templates: buttons in the Day column

| Type    | Severity | Area      | Size | Status | Depends on | Reported        |
| ------- | -------- | --------- | ---- | ------ | ---------- | --------------- |
| feature | P2       | ui · i18n | M    | fixed  | 065        | user 2026-12-06 |

**Kickoff:** `Fix issue 066 (docs/issues/066-day-templates-ui.md) using the fix-issue skill.`

## Problem / request

> "Add btns to the Day container header, save as template, choose template. If template is chosen, on the bottom edit and delete template. each template should have a name."

The UI over #065's data and mutations (decisions are in `docs/issues/065-day-templates-storage.md`).

## Evidence

- `client/src/pages/team/DayColumn.tsx:76-88`: the header (`CardHeader`, "Apply for tomorrow"); the sticky footer with "Left / Whole day".
- `Dropdown`, `Modal`, `useConfirm`, `FormField`/`Input` in `components/ui/`; `Library.tsx`/`TemplateDialog.tsx` for dialog patterns.

## Expected

- **Header** (next to Apply for tomorrow; icon buttons with `title`/`aria-label` if the column is tight):
  - "Save as template" (disabled when the day is empty) → dialog with a Name field → `saveDayTemplate`; a taken name shows the error under the field.
  - "Templates" `Dropdown`: the template names (the chosen one marked), "No templates yet" when empty. Picking one → if the day has open tasks, `useConfirm` "Replace the day's open tasks with ‘Name’?" → `applyDayTemplate` → toast "‘Name’: N tasks planned".
- **Footer**, only when the day has a chosen template (`dayTemplateOf[date]`): "Template: Name" + Edit and Delete.
  - Edit → dialog: Name field + Save, and "Update from this day" (confirm, overwrites its tasks with the day's tasks) → `editDayTemplate`.
  - Delete → `useConfirm` (danger) → `removeDayTemplate`; the footer row goes.
- Day before today: header template buttons hidden like Apply for tomorrow; footer Edit/Delete still shown.
- All text in en/et/ru.

## Plan

1. `ui`: header buttons + `DayTemplateDialog` (save/edit) in `pages/team/`, footer row in `DayColumn`.
2. `i18n`: the new keys under `team.board.dayTemplates` in all three files.

## Tests first

- `client/src/pages/team/Board.test.tsx`: "Save as template names and saves the day"; "choosing a template asks before replacing open tasks, then plans them"; "the footer shows the chosen template with Edit (rename, update from day) and Delete".

## Files likely touched

`pages/team/{DayColumn,DayTemplateDialog}.tsx`, `Board.test.tsx`, `i18n/{en,et,ru}.ts`.

## Docs to update

`docs/behaviour.md` (`/team` Day line), `docs/structure.md`, skill `ui` file list.

## Manual check

Team → Plan: plan a day (shorter minutes on some tasks), Save as template "Short day"; another day → Templates → Short day (confirm when tasks exist) → tasks in the Day pool, done ones kept; footer "Template: Short day" → Edit rename, change a task's minutes on the board → Update from this day → choose on another day shows the new minutes; Delete → footer gone, planned tasks stay. Phone width and et/ru labels.

## Resolution

Header "Save as template" + "Templates" dropdown and a footer "Template: Name" row with Edit/Delete in `DayColumn`; new `DayTemplateDialog` (save/edit, "Update from this day" confirmed). A taken name (400 `details.nameTaken`) shows under the field.
Keys live under `team.plan.dayTemplates` (there is no `team.board`), en/et/ru.
Tests: 4 in `Board.test.tsx` ("Day templates"), seen failing first.
Toast count = the template's task count.
