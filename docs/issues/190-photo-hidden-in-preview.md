# 190 — A photo opened in "Preview as phone" stays behind the editor

| Type | Severity | Area | Size | Status | Depends on | Reported             |
| ---- | -------- | ---- | ---- | ------ | ---------- | -------------------- |
| bug  | P2       | ui   | S    | fixed  | –          | fixer 157 2026-12-28 |

**Kickoff:** `Fix issue 190 (docs/issues/190-photo-hidden-in-preview.md) using the fix-issue skill.`

## Problem / request

Admin, Guides, edit a topic, Preview as phone, tap a photo: nothing is seen. The next Esc closes the hidden viewer.

## Evidence

- `PhotoViewer.tsx`: the portal goes to `document.body`, but the editor is a `showModal()` dialog in the top layer, so
  the viewer is under it and inert. Seen on a throwaway instance (production build), 1200 × 800.

## Expected

The viewer is on top and usable; closing it shows the preview again.

## Plan

1. ui: portal into the open dialog when there is one (or make the viewer a `<dialog>`).

## Tests first

- `PhotoViewer.test.tsx`: "inside an open dialog the viewer is in that dialog"

## Files likely touched

- `client/src/components/ui/PhotoViewer.tsx`

## Docs to update

none

## Manual check

Edit a topic with a photo → Preview as phone → tap the photo, swipe, close.

## Resolution

The viewer portals into the topmost open `<dialog>` (else `body`), so it is in the top layer. Test in `PhotoViewer.test.tsx` seen failing first.
