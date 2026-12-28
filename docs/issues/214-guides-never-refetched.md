# 214 — Guides are never reloaded, so old content gets marked read

| Type | Severity | Area | Size | Status | Depends on | Reported    |
| ---- | -------- | ---- | ---- | ------ | ---------- | ----------- |
| bug  | P1       | ui   | S    | fixed  | –          | H18 testing |

**Kickoff:** `Fix issue 214 (docs/issues/214-guides-never-refetched.md) using the fix-issue skill.`

## Problem / request

Guides load once per app session. A phone left open keeps showing the old topic after the admin changes it; closing that sheet stores `readAt` = now, later than the new `revisedAt`, so the reader is never told about the change. New topics do not appear until a full reload.

## Evidence

- `client/src/context/GuidesContext.tsx` `ensureLoaded`: returns when `loadedRef` is set; nothing else calls `reload` except a failed save.
- `docs/behaviour.md` Read marks: read at or after `revisedAt` counts as read.

## Expected

Opening a guide page or the topic sheet again fetches the guides and marks anew, showing the cached ones meanwhile. Optional: a sheet marks read only the revision it showed.

## Plan

1. ui: `ensureLoaded` reloads when already loaded and not loading (the version guards keep pending edits).
2. Update the Guides client foundation text in `docs/behaviour.md`.

## Tests first

- `client/src/pages/guides/harden.guides.test.tsx`: "#214: a guide page opened again shows what changed on the server meanwhile".

## Files likely touched

- `client/src/context/GuidesContext.tsx`, `docs/behaviour.md`

## Resolution

`ensureLoaded` fetches again whenever a guide page or the topic sheet opens (unless a load is running); cached guides show meanwhile and the version guards keep pending edits. The optional "mark only the shown revision" is not done. Test: the H18 repro.
