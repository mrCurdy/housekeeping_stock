# 089 — Search fields share the row with their tabs or filters

| Type   | Severity | Area | Size | Status | Depends on | Reported        |
| ------ | -------- | ---- | ---- | ------ | ---------- | --------------- |
| change | P2       | ui   | S    | fixed  | 088        | user 2026-12-25 |

**Kickoff:** `Fix issue 089 (docs/issues/089-search-on-the-tab-row.md) using the fix-issue skill.`

## Problem / request

On `/rooms` Inspection the room search sits on its own line under the Status · Inspection tabs
(screenshot: description, tabs, then "Enter a room number" below). The user wants the search on the
same line as the tabs. Same issue on `/cleaning`: the search has its own row above the filter bar.

## Evidence

- `client/src/pages/Rooms.tsx:46`: `<Tabs>` has no `aside`; the search is rendered inside `Inspection.tsx:58`, so it lands in the tab panel.
- `client/src/components/ui/Tabs.tsx`: `aside` already puts a control on the tab row's right (wraps under it on narrow screens). Team uses it for `DateSwitcher` (`client/src/pages/Team.tsx:53`).
- `client/src/pages/Cleaning.tsx:74`: `<RoomSearch>` is a row, `<CleaningFilters>` the next row.
- `client/src/pages/rooms/RoomSearch.tsx:14`: `sm:max-w-sm` width, fine in a row.
- Checked, not affected: Library search (`team/Library.tsx:103`, inside its own column), RoomPicker (inside a dialog).

## Expected

- `/rooms/inspection`, width ≥ `sm`: the search is on the tab row, right of the tabs. Narrower: it wraps under the tabs (the `Tabs` behaviour).
- `/cleaning`, width ≥ `sm`: the search and the filter bar share one row (search first, filters after); narrower: stacked as now.
- Search behaviour unchanged (number prefix, × clears, Escape clears, not remembered).

## Plan

1. client only; no shared, server or db change.
2. `Rooms.tsx`: own the Inspection search state here (`useState`), pass `search`/`onSearch` into `Inspection`, and set `aside` to `<RoomSearch>` when `tab === 'inspection'` and rooms exist.
3. `Inspection.tsx`: take `search`/`onSearch` as props instead of its own state; remove its `RoomSearch` line.
4. `Cleaning.tsx`: put `RoomSearch` in the same flex row as `CleaningFilters` (wrap on phones); check `CleaningFilters` props first.
5. Skill `ui` if the pattern needs a note; no i18n change.

## Tests first

- `client/src/pages/Rooms.test.tsx`: "the room search sits in the tab row on the Inspection tab" (the search is inside the `tablist` container's parent, not in the panel).
- `client/src/pages/Rooms.test.tsx`: "typing in the search filters the Inspection cards" (keeps behaviour after the state move).
- `client/src/pages/Cleaning.test.tsx`: "the search and the filter bar share a row".

## Files likely touched

- `client/src/pages/Rooms.tsx`, `client/src/pages/rooms/Inspection.tsx`
- `client/src/pages/Cleaning.tsx`
- `client/src/pages/Rooms.test.tsx`, `client/src/pages/Cleaning.test.tsx`

## Docs to update

`docs/behaviour.md` only if the Inspection search text describes its position · or "none".

## Manual check

Desktop: Rooms → Inspection: search right of Status · Inspection; type a number → cards filter; switch to Status and back: search empty (not remembered). Cleaning: search and filters on one row. Phone: both stack as before.

## Resolution

`Rooms.tsx` owns the Inspection search and shows it as the `Tabs` `aside`; it is cleared on leaving the tab (any navigation).
`Cleaning.tsx` puts the search (`sm:w-56`, narrower than the plan assumed, so the filters fit) and `CleaningFilters` in one row from `sm`.
Tests: one in `Rooms.test.tsx` (tab row, filtering, forgotten) and one in `Cleaning.test.tsx` (shared row).
