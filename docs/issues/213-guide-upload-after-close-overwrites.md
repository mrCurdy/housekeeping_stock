# 213 — A photo upload finishing after the editor closed undoes newer edits

| Type | Severity | Area | Size | Status | Depends on | Reported    |
| ---- | -------- | ---- | ---- | ------ | ---------- | ----------- |
| bug  | P1       | ui   | S    | fixed  | –          | H18 testing |

**Kickoff:** `Fix issue 213 (docs/issues/213-guide-upload-after-close-overwrites.md) using the fix-issue skill.`

## Problem / request

Admin starts a photo upload, closes the topic editor, reopens it and edits a caption (or deletes a photo). When the old upload finishes, the closed editor saves its own stale album: the caption is lost, or a deleted photo comes back pointing at a removed image.

## Evidence

- `client/src/pages/guides/TopicEditor.tsx:72-85`: `photosRef` follows the data only while the editor is mounted; `addFiles` keeps running after unmount and sends the whole array.

## Expected

A finished upload appends its photo to the album as it is now; nothing else changes.

## Plan

1. ui: append against the context's current topic (e.g. a functional append in `GuidesContext`) instead of the editor's ref.

## Tests first

- `client/src/pages/guides/harden.guides.test.tsx`: "#213: an upload finishing after the editor was reopened keeps the newer edits".

## Files likely touched

- `client/src/pages/guides/TopicEditor.tsx`, `client/src/context/GuidesContext.tsx`

## Resolution

New `appendPhoto` in `GuidesContext` adds an uploaded photo to the album as it is now (a ref kept in step with the stored data), so a closed editor's upload no longer sends its old list. A full album or removed topic marks the upload failed. Test: the H18 repro (also checks the photo arrives).
