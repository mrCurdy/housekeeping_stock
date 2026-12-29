# 211 — Editing a guide photo or point overwrites the base text

| Type | Severity | Area | Size | Status | Depends on | Reported    |
| ---- | -------- | ---- | ---- | ------ | ---------- | ----------- |
| bug  | P1       | ui   | S    | fixed  | –          | H18 testing |

**Kickoff:** `Fix issue 211 (docs/issues/211-guide-captions-overwrite-base.md) using the fix-issue skill.`

## Problem / request

Admin, topic editor. The editor builds the photo and checklist lists from the localized data and writes the typed caption or point into the base `caption`/`text`; `captions`/`texts` of the UI language are never written. A caption typed in Estonian replaces the English base for every reader, and where a version exists (restored backup) the edit does not show at all and any photo or point change copies the viewer's version over the base.

## Evidence

- `client/src/pages/guides/TopicEditor.tsx:66`: `data.topics` is `localizeGuides(raw)`; `setPhoto`, `setTone`, reorder and `savePoints` send those objects back.
- `docs/behaviour.md` Guides: captions and checklist points have per-language versions; `docs/plan-guides.md:196`: edits save in the UI language's version.

## Expected

Like titles and topic text: an edit changes the version of the UI language; base and other versions stay. Changing the tone or order changes no text. A new point or caption also fills the base when it is empty (see 212).

## Plan

1. ui: build the lists to save from `rawData`, show the localized text, and write caption/point edits with the `renameIn` rule into `captions`/`texts`.
2. The existing case `TopicEditor.test.tsx` "a caption saves on blur" asserts the base: update it.

## Tests first

- `client/src/pages/guides/harden.guides.test.tsx`: "#211: a caption edit changes the version of the UI language, not the base" (add a checklist point case).

## Files likely touched

- `client/src/pages/guides/TopicEditor.tsx`

## Resolution

`TopicEditor` builds the photo and checklist saves on `rawData` and writes a typed caption or point into the UI language's version (empty base filled). Clearing a caption that has no other language version clears the base, so it can still be removed. Updated the old "a caption saves on blur" case; added a point case. Content already overwritten in the base is left as it is.
