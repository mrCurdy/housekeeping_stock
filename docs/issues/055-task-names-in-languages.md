# 055 — Task titles (and descriptions) in several languages, like items and rooms

| Type    | Severity | Area                             | Size | Status | Depends on | Reported        |
| ------- | -------- | -------------------------------- | ---- | ------ | ---------- | --------------- |
| feature | P2       | shared · db · server · ui · i18n | M    | fixed  | –          | user 2026-12-02 |

**Kickoff:** `Fix issue 055 (docs/issues/055-task-names-in-languages.md) using the fix-issue skill.`

## Problem / request

> "apply translation rules for tasks same as for items and room managment"

Admin edits tasks in one UI language; members read them in theirs (#035).

## Decisions (dispatcher; the user may change them before the go)

- Same rules as `docs/behaviour.md:34-39` ("Names in several languages"): base + `{ en?, et?, ru? }` versions, edit/create sends `lang` and changes only that version (`renameIn`/`createdName`), a missing version shows the base and is marked `text-untranslated` for the admin, Enter on the unchanged field confirms it.
- Applies to the library task's **title and description**. Day copies show the template's versions too, so a copied task follows later translations (copies keep their own base title for deleted templates).
- The built-in General cleaning: '' keeps the app's translation per language; editing it in a language stores only that version (removes weak spot `docs/behaviour.md:208`).
- Board (admin language) and My day (member's language) both use `displayName`.

## Evidence

- `shared/src/team.ts:104-105` (template `title`, `description`), `:123-124` (day task copies), `:192-196` (built-in '' title).
- `shared/src/names.ts`: `displayName`, `renameIn`, `createdName`, `localizeNames`, `hasOwnName`.
- `server/src/db/sqlite/team.ts:65` `copyTemplate` copies the title into each day task.
- `client/src/pages/team/TemplateDialog.tsx` (editor), `Library.tsx`, `TaskCard.tsx`, `pages/myday/`.

## Expected

- Admin in English creates "Room check-in"; switches to Eesti → shown grey-marked "Room check-in"; types "Toa sisseregistreerimine" → saved as the et version; English stays.
- Maria with Russian sees the ru version where it exists, else the base.
- Old data/backups without versions keep working (no `titles` = base only).

## Plan

1. `shared`: `titles?`/`descriptions?` (`Names`) on `TeamTemplate` (and on `TeamDayTask` if copies store them; prefer reading the template's versions via `templateId`); schemas; `localizeNames` covers templates; `normalizeStockData` drops blanks.
2. `sqlite-db`: new migration (nullable JSON `titles`, `descriptions` on `team_templates`; day tasks only if needed); create/patch with `lang`.
3. Routes: template create/patch accept `lang` (`allow('team')` already); `/me/day` localizes for the member's language.
4. `ui` + `i18n`: `TemplateDialog` sends `lang`; untranslated marking in Library/TaskCard like items; tooltip text exists already (reuse).

## Tests first

- `server/tests/team.names.test.ts`: "renaming a template in et keeps the en title", "create stores base and that language", "/me/day shows the member's language version, else the base".
- `client/src/pages/team/Library.test.tsx`: "an untranslated task title is marked for the admin".

## Files likely touched

- `shared/src/{team.ts,schemas.ts,names.ts}`, `server/src/db/sqlite/{team.ts,migrations.ts,rows.ts}`, `server/src/routes/{team.ts,me.ts}`, `client/src/pages/team/{TemplateDialog,Library,TaskCard}.tsx`, `pages/myday/`, `context/StockContext.tsx` (localize), tests.

## Docs to update

`docs/behaviour.md` (Names in several languages: add tasks; Team; remove weak spot :208) · `i18n` skill if it lists translated entities.

## Manual check

Admin en: new task "Room check-in"; switch to et: grey-marked, rename to Estonian; back to en: English still. Phone as Maria in ru/et: her language or the base. General cleaning: rename in et only, en still translated.

## Resolution

- `TaskTemplate.titles?`/`descriptions?` (migration 21, JSON columns); shared `createdTitles`, `retitleTemplate`, `localizeTask`, `localizeTeam`; backups keep and clean the versions.
- Template create/patch accept `lang`; the client sends the UI language and updates optimistically with `retitleTemplate`. Day copies show the template's versions (no storage on copies).
- `/me/day` localizes for the member's stored `look.lang` (no query param needed); `titleMissing` is stripped there.
- Library and board cards mark `titleMissing` for the admin (`useUntranslated`). The built-in cleaning keeps its '' base; the dialog doesn't send its unchanged app-translated title. Weak spot removed.
- Save in the dialog stores the shown title in the UI language (confirms an untranslated one). Tests: `server/tests/team.names.test.ts`, `Library.test.tsx` (#055 block).
