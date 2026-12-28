# 212 — Topic text written in the editor is empty for other languages

| Type | Severity | Area             | Size | Status | Depends on | Reported    |
| ---- | -------- | ---------------- | ---- | ------ | ---------- | ----------- |
| bug  | P1       | shared · db · ui | S    | fixed  | –          | H18 testing |

**Kickoff:** `Fix issue 212 (docs/issues/212-guide-text-empty-in-other-languages.md) using the fix-issue skill.`

## Problem / request

Admin adds a topic (title only) and writes its text in the editor with the UI in Russian. The text is stored only as `texts.ru`; the base stays `''`, so English and Estonian readers see no text at all.

## Evidence

- `server/src/db/sqlite/guides.ts` `retext`: with `lang` only `texts[lang]` changes.
- `client/src/context/GuidesContext.tsx` `withText`: same rule.
- `docs/behaviour.md` Guides: a missing version shows the base.

## Expected

A first text in any language is what other languages fall back to: when the base is empty, the save fills it too. An existing base is not replaced.

## Plan

1. db: `retext` fills an empty base.
2. ui: the same in `withText` (optimistic state).

## Tests first

- `server/tests/harden.guides.test.ts`: "#212: text first written in the editor is shown to readers of other languages".

## Files likely touched

- `server/src/db/sqlite/guides.ts`, `client/src/context/GuidesContext.tsx`

## Resolution

`retext` (db) and `withText` (optimistic state) fill an empty base text along with the language version; an existing base stays. Test: the H18 repro. Topics saved before the fix keep their empty base until their text is saved again (no data rewrite).
