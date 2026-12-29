# Plan: Guides (photo albums for the staff, linked from tasks)

Do one step per session with the `plan-step` skill ("do step N of docs/plan-guides.md"), or all of
them with `run-stage`. Every step ends green (`npm run lint && npm run typecheck && npm test`) and
makes one commit. Steps run in order. Start only after the open #064–#066 work is committed
(migration numbers: take the next free one at the time of the step, never edit an applied one).

## Context

The admin writes job guides for the staff on a desktop: mostly **photos with a description**, used
like a visual checklist ("the bed looks like this", "towels folded like this"). The staff read them
on phones. A library task (Team) can point at one **topic** of a guide; on My day the task card gets
a small 📄 button that opens that topic, with a big Back. Back marks the topic **read** (grey icon);
when the admin updates a read topic, the icon turns **attention-coloured** until it is read again.
A guide can be **printed / saved as PDF** from the browser.

Built in Fomka only (option A): no Word/Google/PDF import, no new libraries. Photos are resized in
the browser (canvas) and stored in SQLite.

## Decisions

Confirmed with the user:

- Content is written in Fomka (no import). Export = a print view (browser Print → paper or PDF).
- A topic is mainly an **album**: numbered photos, each with a description. A topic may also have
  an optional **checklist** (read-only points; empty ☐ boxes on print).
- Photos open in a **full-screen viewer like a phone's photos app**: swipe between photos, pinch and
  double-tap zoom, pan when zoomed, decent quality.
- **Back** closes the topic and marks it read → the task's 📄 icon is grey. A topic updated after
  it was read → the icon gets a more visible, theme-following colour until read again.

Defaults chosen in planning (change here before running a step if you disagree):

- **Name:** "Guides" (et "Juhendid", ru "Инструкции"); route `/guides`. A guide has **topics**.
- **Languages:** guide titles, topic titles, topic text, photo captions and checklist points have
  per-language versions like library tasks (#055, `LocalizedNames` in `shared/src/names.ts`): the
  admin edits the version of the UI language, readers see theirs, falling back to the base.
- **Who reads:** new staff permission `guides` (housekeeper on by default, reception off; set in
  Settings' role matrix like the others). Editing = new admin-only permission `guidesEdit`.
- **Read marks:** per member on the server (personal PIN sessions). Shared housekeeper PIN / QR
  sessions (no member) keep read marks in `localStorage` on the device.
- **"Updated":** saving a topic's content (title, text, photos, captions, checklist) sets its
  `revisedAt`, except when the admin ticks **"Small fix – don't mark as updated"** in the editor.
  Reordering topics or renaming the guide never counts.
- **Icon states** on a task (`guideMark` rule, step 1): no link → no button; never read →
  `text-primary` outline icon; read and current → `text-fg-muted` (grey); updated since read →
  filled chip `bg-primary text-primary-fg` with a small dot (follows palette and dark mode).
- **Titles never get "…":** task, guide and topic titles in every new or changed place (My day
  card next to the 📄 button, the topic sheet's top bar, guide/topic lists, the template dialog's
  picker, print) wrap onto a second line when needed (`break-words`, no `truncate`, no single-line
  ellipsis). The 📄 button takes its own column at the card's right, so the title wraps beside it
  and is never covered. Pickers use `Dropdown` (its rows can wrap), not a native `<select>`.
- **Link lives on the library task** (`TaskTemplate.guideTopicId`); day copies show their
  template's current link, read live like the template colour (#053). The built-in General cleaning
  task can be linked too. A removed topic = no button (the template dialog shows "Topic removed").
- **Guides are not in `StockData` / `GET /data`** (no 15 s polling of guide content): own endpoints,
  loaded when a guide page opens. Backup (`GET /data?full=1`) and the daily JSON snapshot include
  guide **text** (optional `guides` key, old backups load without it, a restore without it keeps the
  stored guides); **photos stay only in the DB file** (`deploy.sh` copies it). A restored photo id
  that has no image shows a "Photo missing" placeholder.
- **Photo quality:** resized in the browser to max 2560 px on the long side, JPEG q 0.85 (≈ 300–
  800 KB), plus a 480 px thumbnail; EXIF rotation applied (`createImageBitmap(…, { imageOrientation:
  'from-image' })`). Upload limit 10 MB per original file, 50 photos per topic.

## Data model (shared/src/types.ts)

```ts
interface Guide { id; title; titles?: LocalizedNames; pos }            // order by pos
interface GuideTopic {
  id; guideId; title; titles?; text: string; texts?;                    // '' = no text
  photos: GuidePhoto[];                                                  // album order
  checklist?: GuidePoint[];                                              // missing = none
  revisedAt: string;                                                     // ISO, see "Updated"
  pos;
}
interface GuidePhoto { imageId; caption: string; captions?; w; h; tone?: 'do' | 'dont' }
interface GuidePoint { id; text; texts? }
interface GuideData { guides: Guide[]; topics: GuideTopic[] }
// read state: { [topicId]: ISO readAt } per member (server) or per device (localStorage)
```

`tone` is optional: a ✅ / ❌ corner badge for "right / wrong" example photos.

## Steps

- [x] **1. Shared types, schemas and rules** (no skill)
  - `shared/src/types.ts`: the types above; `TaskTemplate.guideTopicId?: string`;
    `MyDayTask.guide?: { topicId; mark: GuideMark }`.
  - `shared/src/guides.ts` (+ `guides.test.ts`, export in `index.ts`):
    `guideMark(revisedAt, readAt?) → 'unread' | 'read' | 'updated'`; `normalizeGuides(data)`
    (drops photos without `imageId`, empty points, topics of missing guides, empty `checklist`);
    `localizeGuides(data, lang)` (as `localizeNames`); `topicImageIds(data)` (for orphan cleanup).
  - `shared/src/schemas.ts`: zod bodies for guide / topic create and patch (`lang?`, `minor?`),
    photo list (≤ 50), checklist (≤ 50 points, ≤ 300 chars), `guideTopicId` on template bodies;
    `backupSchema` gets optional `guides`.
  - `shared/src/auth.ts`: `guides` in `STAFF_PERMISSIONS` (default housekeeper), `guidesEdit` admin
    only.
  - Tests: `guideMark` all three states and equal times; normalize; localize fallback; role defaults.
  - Notes: `TaskTemplate.guideTopicId` and `MyDayTask.guide` sit in `shared/src/team.ts` (where
    those interfaces are); `GuideMark` + the guide interfaces in `types.ts`. `normalizeGuides` keeps
    the given order (the server orders by `pos`). `backupSchema` outputs `StockData & { guides? }`.
    The new staff permission got its `settings.roles.perm.guides` label in en/et/ru (Roles card)
    and the default-permission tests moved to the new defaults. `Db.team.patchTemplate` now accepts
    `guideTopicId?: string | null` at the type level only (step 4 stores it).

- [x] **2. Storage** (skill `sqlite-db`)
  - Migration: `guides` (id, title, titles, pos), `guide_topics` (id, guide_id, title, titles, text,
    texts, photos JSON, checklist JSON, revised_at, pos), `guide_images` (id, mime, w, h, data BLOB,
    thumb BLOB, created_at), `guide_reads` (member_id, topic_id, read_at; PK both),
    `team_templates.guide_topic_id`.
  - `server/src/db/sqlite/guides.ts` + methods on `Db` (`db/types.ts`): list (without blobs),
    create/patch/delete/order guides and topics (`revisedAt` set unless `minor`), add image, get image
    (full / thumb), delete images no topic uses (in the same transaction as the topic change that
    dropped them; deleting a guide deletes its topics and their images), reads get/set per member.
    Deleting a guide or topic leaves `guide_topic_id` on templates (no foreign keys; readers treat a
    missing topic as no link). Removing a member drops their reads.
  - `rows.ts` snapshot/fill: guide text in the daily snapshot and `importJson`/restore, images never.
  - Tests in `server/tests/guides.db.test.ts`: CRUD, order, `revisedAt` vs `minor`, orphan images
    removed, restore without `guides` keeps them.
  - Notes: `snapshot({ guides: true })` includes the text (the daily backup does; `GET /data?full=1`
    in step 3 will too); `fill` replaces the guide text only when `guides` is present and then
    drops unused images and orphan reads. `team_templates.guide_topic_id` is mapped by `rows.ts`
    (`toTemplate`/`insertTemplate`) but `patchTemplate` stores it in step 4.

- [x] **3. API** (skill `auth`)
  - `server/src/routes/guides.ts`, mounted in `app.ts`:
    - `GET /guides` (`guides` or `guidesEdit`) → `GuideData` (text only).
    - `guidesEdit`: `POST/PATCH/DELETE /guides/:id`, `PUT /guides/order`;
      `POST /guides/:id/topics`, `PATCH/DELETE /guide-topics/:id`, `PUT /guides/:id/topics/order`.
    - `POST /guide-images` (`guidesEdit`): JSON `{ full, thumb, w, h }` (base64; the existing JSON
      limit is 20 mb, so no multipart library) → 201 `{ id, w, h }`. Rejects bytes that aren't
      JPEG/PNG/WebP (magic bytes) and a full image over 8 MB (400).
    - `GET /guide-images/:id` and `?size=thumb` (`guides` or `guidesEdit`): bytes,
      `Cache-Control: private, max-age=31536000, immutable` (ids never reused); 404 unknown.
  - `GET /data?full=1` adds `guides` (text) for Backup; `POST /restore` accepts it.
  - Tests `server/tests/guides.test.ts`: role matrix (reception 403 by default, housekeeper reads,
    only admin edits), 404s, image round trip and cache header, bad image 400.
  - Notes: the read routes use `allow('guides')` (admin has every permission, so `guidesEdit`
    implies it); `GET /data?full=1` adds `guides` only when the role has `guides` (no backup leak
    to reception); the image body is `guideImageSchema` in `shared/src/schemas.ts`, and the thumb
    must be the same format as the full photo (one `mime` per stored image).

- [x] **4. Task links and read marks on the server** (skills `auth`, `sqlite-db`)
  - Template `POST`/`PATCH` take `guideTopicId` (string or `null` = remove; unknown topic → 404).
  - `PUT /me/guide-reads/:topicId` (member sessions, `guides`) → `{ topicId, readAt }` (server time).
  - `GET /me/day` (and the `PUT /me/tasks/:id/done` answer): each task whose template links an
    existing topic carries `guide: { topicId, mark }` (`guideMark` with the member's read).
  - `GET /me/guide-reads` → the member's `{ [topicId]: readAt }` (for the Guides page).
  - Tests: link set/cleared/unknown; mark goes unread → read → updated (patch without `minor`) →
    read; `minor` keeps read; another member's reads separate; removed topic → no `guide`.

- [x] **5. Client foundation: photos and the viewer** (skill `ui`)
  - `client/src/lib/images.ts`: `prepareImage(file) → { full: Blob, thumb: Blob, w, h }` (canvas,
    EXIF rotation, max 2560 / 480 px, JPEG 0.85 / 0.8). Unit test with a mocked canvas.
  - `client/src/context/GuidesContext.tsx` (or `pages/guides/useGuides.ts` if only pages use it):
    loads `GET /guides` + reads when a guide page or the topic sheet opens; mutations optimistic like
    `StockContext` (change at once, one request, failure → toast + reload). Read marks: server for
    members, `localStorage['fomka.guideReads']` otherwise (`useGuideReads()` hides the difference).
  - `client/src/components/ui/PhotoViewer.tsx` (export in `index.ts`, case in `ui.test.tsx`):
    full-screen overlay on a new token `--color-viewer-bg` (light and dark); swipe left/right,
    pinch zoom 1–4×, double-tap 1× ↔ 2.5× at the tap point, pan when zoomed, swipe down to close
    (at 1×), tap toggles the caption and the top bar ("3 / 12", ✕); thumb shown until the full image
    loads, neighbours preloaded; arrows / Esc on desktop; `motion-safe:` transitions. Pointer events
    only, no library. Opens with a history entry so the phone's back gesture closes it.
  - Notes: `GuidesContext` is in `context/` (used by the topic sheet on any page and My day's
    marks) and `useGuides()` / `useGuideReads()` auto-call `ensureLoaded()` so a guide page or the
    topic sheet triggers the first `GET /guides` + `/me/guide-reads`; the context also carries the
    guide/topic mutations and `uploadGuideImage` for the editor. `PhotoViewer` takes photo URLs
    (`guideImageUrl` in `lib/images.ts`), `index`, `onClose`, optional `label`; the dark overlay also
    adds `--viewer-fg`. A tap toggles the bars at once and a double-tap toggles them back while it
    zooms.

- [x] **6. Reader: Guides page and topic sheet** (skills `ui`, `i18n`)
  - `client/src/pages/Guides.tsx` + `pages/guides/`: route `/guides` (list of guides) and
    `/guides/:guideId` (topics with their mark: grey ✓ read, dot = updated); NAV "Guides" (icon
    `BookOpen`, `perm: 'guides'`, admin sees it too). Phone first.
  - `pages/guides/TopicSheet.tsx`: full-screen sheet opened by `?topic=<id>` on **any** page (so My
    day stays mounted and keeps its scroll). Top bar: big **← Back**, title. Body: text, then the
    album: numbered photo cards (photo full width, "1", caption under it, ✅/❌ badge), then the
    optional checklist (non-clickable circles). Tap a photo → `PhotoViewer` at it. Back, the phone's
    back gesture and Esc all close it **and mark the topic read**. Missing topic → "This topic was
    removed" + Back. The top bar's title wraps to two lines (no "…"); topic and guide titles in the
    lists wrap too.
  - Text in en/et/ru. Tests: list, topic renders photos in order, Back marks read (server for a
    member, localStorage for the shared session), removed topic.
  - Decision: the read mark is written when the sheet unmounts (any close, not only Back), so Esc and the phone's back gesture mark it too. `GuidesApi` gained `loaded` (the sheet shows a spinner until the first load, never "removed"). The sheet is mounted once in `AppShell` by `TopicSheetHost`, so it works on every page.

- [x] **7. Admin editor** (skills `ui`, `i18n`)
  - On `/guides` with `guidesEdit`: add / rename / delete (confirmed) / reorder guides; in a guide,
    add / rename / delete / reorder topics (`DragGrip`, `useDragSort`).
  - Topic editor (desktop layout, `pages/guides/TopicEditor.tsx`): title, text, **photo drop zone**
    (drag files in or pick several; each runs `prepareImage`, uploads with a progress row, failures
    listed), photo cards in a grid with caption field, ✅/❌/none toggle, drag reorder, delete
    (confirmed); "Add checklist" → points (add, edit, reorder, delete); "Small fix – don't mark as
    updated" checkbox next to Save state; "Preview as phone" opens the `TopicSheet`.
  - Edits save per field like the rest of the app (`CommitInput`), in the UI language's version.
  - Tests: upload flow with a mocked `prepareImage`, caption save, reorder, minor flag sent.
  - Decision: the photo album is one column of cards (thumb, caption, ✅/❌, grip), not a grid, because `useDragSort` reorders a list; the editor opens as a dialog from ✎ on a topic row (not a route). Upload progress is per file (uploading / failed), not per byte. Edits save on blur or Enter (no Save button), so "Small fix" applies to each save while ticked. Reorder by grip also works with ↑/↓.

- [ ] **8. Link a task to a topic** (skills `ui`, `i18n`)
  - `pages/team/TemplateDialog.tsx`: "Guide" picker (guide → topic, `Dropdown`, titles wrap),
    "None", "Open" link; a removed topic shows "Topic removed" with a Clear button.
  - Library card (`Library.tsx`): a small 📄 when linked.
  - Tests: pick, clear, removed topic.

- [ ] **9. 📄 button on My day** (skills `ui`, `i18n`)
  - `pages/myday/TaskCard.tsx`: a 44 px touch target in the card's top-right corner when
    `task.guide` is set, in its own right column (the title wraps to two lines beside it, never
    "…"), coloured by `mark` (Decisions → icon states), `aria-label` "Open guide:
    <topic>" / "… (updated)". Tap → `?topic=<id>`; closing marks read and the icon turns grey at
    once (optimistic, then `GET /me/day` agrees). Group cards of identical copies show one button.
  - Shared housekeeper sessions have no My day; nothing else changes there.
  - Tests: three colours, tap opens the sheet, Back greys it, updated topic shows the chip, a long
    title with the button has no `truncate`/ellipsis class and wraps.

- [ ] **10. Print / export** (skills `ui`, `i18n`)
  - "Print" on a guide (and on a topic) → `/guides/:guideId/print` (`?topic=` for one): a clean
    document outside the app shell: cover with the guide title and date, table of contents, each
    topic on a new page, photos 2 per row (full image, numbered, caption under), checklist with
    empty ☐ boxes. `@media print` styles in `styles/index.css` (A4, margins, `break-inside: avoid`
    for photo cards). A language picker (en/et/ru) before printing. Calls `window.print()` after
    the images load; the browser's "Save as PDF" makes the file.
  - Tests: print view renders all topics in order and the checklist boxes.
  - Finish: `docs/behaviour.md` (Guides page section, data model, backups), `docs/structure.md`
    (files, routes), `ui` skill "Page files" — each earlier step already updated its own parts;
    this step checks they agree. Add a small demo guide to `npm run seed` (text + checklist, no
    photos).

## Later (not in this plan)

- "I've read it" confirmations and an admin overview of who has read what.
- Search across guides; links from the daily checklist; "Your role" page from a member profile.
- Word/Google import (would need `mammoth`), PDF attachments.
