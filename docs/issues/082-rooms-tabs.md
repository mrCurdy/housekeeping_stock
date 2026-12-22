# 082 — /rooms: two tabs, Inspection and Status

| Type                   | Severity | Area                 | Size | Status | Depends on | Reported        |
| ---------------------- | -------- | -------------------- | ---- | ------ | ---------- | --------------- |
| feature                | P2       | ui · i18n            | S    | fixed  | –          | user 2026-12-22 |

**Kickoff:** `Fix issue 082 (docs/issues/082-rooms-tabs.md) using the fix-issue skill.`

## Problem / request

Admin's `/rooms` page holds one view, "Inspection" (today's cards, search, level filter, sort). The
user wants two tabs on the page: **Inspection** (the current page, unchanged) and **Status** (a new
view, see #083). **Status is the default tab.** Admin only, as now.

## Evidence

- `client/src/pages/Rooms.tsx:33-134`: one page, no tabs; `PageHeader` then the filters and cards.
- `client/src/App.tsx:45`: `rooms` is the only route; `AppShell` redirects non-admins via `NAV`.

## Expected

- `/rooms` opens the **Status** tab (the new view; until #083 lands it can be a placeholder card).
- `/rooms/inspection` shows the current page exactly as today.
- Tabs are links (`NavLink`-style, or a tab bar with `role="tablist"`), so the URL, reload and back
  button keep the tab. Active tab marked with `aria-current` / `aria-selected`.
- Search and filter state stay as they are per tab (Inspection keeps its own stored view).

## Plan

1. Client: `App.tsx` route `rooms` → nested `rooms` with index = Status, `inspection` = Inspection
   (the existing `Rooms` page moves to a child route; keep the lazy import).
2. A small tab bar in the page header area (`components/ui/` if there is a tab component, else a
   local one with the design tokens; no new library).
3. i18n: "Status" / "Inspection" in en, et, ru (`rooms.tabs.*`).
4. `docs/structure.md` (routes), `docs/behaviour.md` `/rooms` section (tabs, default), `ui` skill
   page files.

## Tests first

- `client/src/pages/Rooms.test.tsx`: "/rooms opens Status tab"; "/rooms/inspection shows the cards";
  tab links switch the URL; non-admin still redirected (existing AppShell test).

## Files likely touched

- `client/src/App.tsx`, `client/src/pages/Rooms.tsx`, `client/src/pages/rooms/` (tab bar),
  `client/src/i18n/{en,et,ru}.ts`, `docs/structure.md`, `docs/behaviour.md`

## Docs to update

`docs/structure.md` (routes) · `docs/behaviour.md` (`/rooms`) · skill `ui` (page files).

## Manual check

Admin: `/rooms` opens Status; click Inspection → current page; reload keeps the tab; et/ru labels.

## Resolution

`/rooms` is now a `Tabs` page: Status (default, placeholder card until #083) and Inspection
(`/rooms/inspection`, the old page moved unchanged to `pages/rooms/Inspection.tsx`).
One `rooms/:tab?` route and the shared `Tabs` component (as `/team`), instead of nested routes and a new tab bar.
Tests: three in `Rooms.test.tsx` "rooms tabs"; the existing page tests now open `/rooms/inspection`.
The Inspection search (never stored) clears on a tab switch; filters stay remembered.
