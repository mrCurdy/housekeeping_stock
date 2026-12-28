# 177 — A just-uploaded guide photo is deleted by another photo save

| Type | Severity | Area        | Size | Status | Depends on | Reported          |
| ---- | -------- | ----------- | ---- | ------ | ---------- | ----------------- |
| bug  | P2       | db · server | S    | fixed  | –          | tester 2026-12-28 |

**Kickoff:** `Fix issue 177 (docs/issues/177-guide-photo-cleanup-race.md) using the fix-issue skill.`

## Problem / request

The editor uploads a photo (`POST /guide-images`) and only then saves the topic's album. Any photo
save, topic delete or guide delete that reaches the server in between (a caption committed while an
upload is running, another admin's editor) deletes every unreferenced image, the new one included.
The topic is then saved pointing at a missing image ("Photo missing").

## Evidence

- `server/src/db/sqlite/rows.ts` `cleanupGuideImages`: deletes all images no topic refers to
- `server/src/db/sqlite/guides.ts` `patchTopic`, `deleteTopic`, `deleteGuide` call it
- `client/src/pages/guides/TopicEditor.tsx` `addFiles`: upload, then `savePhotos`

## Expected

An image uploaded moments ago survives other saves, so the save that follows finds it. Images that
a change drops, and uploads that were never attached, are still removed (the latter may be later).

## Plan

1. Db (`sqlite-db`): `cleanupGuideImages` spares unreferenced images whose `created_at` is recent
   (e.g. under an hour), or deletes only the ids the change dropped plus older orphans. No migration.
2. `server/tests/guides.db.test.ts` "images: add/get…" expects a never-used image to go at once:
   adjust it to the chosen rule.

## Tests first

- `server/tests/harden.db.test.ts`: "#177: saving another topic's photos keeps a photo that was just uploaded"

## Files likely touched

- `server/src/db/sqlite/rows.ts`, `server/src/db/sqlite/guides.ts`, `server/tests/guides.db.test.ts`

## Docs to update

`docs/behaviour.md` (Guides storage) · skill `sqlite-db` (`guide_images` row).

## Manual check

Admin, a guide topic: add several photos and edit a caption while they upload; all photos show.

## Resolution

`cleanupGuideImages(before)` deletes at once only images the change dropped; other unused ones after an hour. No migration.
Tests: `harden.db` #177 (now `it`); `guides.db` images test adjusted (a fresh never-used upload survives, a 2-hour-old one goes).
