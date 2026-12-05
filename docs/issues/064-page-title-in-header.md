# 064 — Desktop: page title centred in the top header, description on the left

| Type   | Severity | Area | Size | Status | Depends on | Reported        |
| ------ | -------- | ---- | ---- | ------ | ---------- | --------------- |
| change | P2       | ui   | M    | fixed  | 063        | user 2026-12-05 |

**Kickoff:** `Fix issue 064 (docs/issues/064-page-title-in-header.md) using the fix-issue skill.`

## Problem / request

> "I want you to place Title to the middle of the Header for desktop. Make it so Page title stays on the middle, and description on the left above the header."

Screenshot (Team → Plan, desktop, dark): the top bar has ☰ Fomka on the left and the toggles on the right, empty middle;
below it the page shows "Team" (h1) and the description on the left, then the tabs and the DateSwitcher.

## Evidence

- `client/src/components/layout/PageHeader.tsx`: h1 + description in one block, `actions` on the right; used by all 8 pages.
- `client/src/components/layout/AppShell.tsx:138-162`: the header (`Brand`, `flex-1` spacer, toggles); `desktop` state at `:99` (matchMedia, the same switch the sidebar uses).

## Expected

- **Desktop** (AppShell's `desktop`): the page's h1 shows in the middle of the top header, centred on the whole bar
  (absolute centre, not between the side groups), `truncate` with a max width so it never covers Brand or the toggles; same size as the brand text, semibold.
- The description stays where the title was: on the left at the top of the page, with the `actions` (DateSwitcher) still on the right in the same row.
  Pages without a description show no empty gap there (actions only, or nothing).
- **Phone:** unchanged (title + description in the page, centred as now).
- It stays one `h1` per page (moved, not duplicated), so headings and tests keep working.

## Plan

1. `ui`: AppShell gives a header title slot through a small context (`PageTitleContext` in `components/layout/`, value = the slot element on desktop, `null` on phone).
2. `PageHeader` portals the h1 into the slot when there is one, otherwise renders it as now; the left block keeps the description.
3. Docs: `docs/structure.md` / ui skill line for `PageHeader` if they describe it.

## Tests first

- `client/src/components/layout/AppShell.test.tsx`: "on desktop the page title is in the header, the description stays in the page";
  "on a phone the page title stays in the page" (mock `matchMedia` as the existing tests do).

## Files likely touched

`components/layout/{AppShell,PageHeader}.tsx`, a new `components/layout/PageTitleContext.ts(x)`, `AppShell.test.tsx`, docs.

## Docs to update

`docs/structure.md` (layout files), skill `ui` if it describes `PageHeader`.

## Manual check

Desktop: each page (Stock, Counter, Checklist, Rooms, Cleaning, Team, Settings, My day) shows its title centred in the top bar, description left with the DateSwitcher right;
sidebar open/closed keeps the title centred; long My day greeting truncates. Phone width: as before.

## Resolution

AppShell renders a centred absolute slot in the header on desktop and provides it via the new `PageTitleContext`; `PageHeader` portals its h1 there (truncate, 40% width), keeping description left and actions right; phone unchanged.
Tests: two in `AppShell.test.tsx` (desktop h1 in banner, description in main; phone h1 in main), failed first.
No decisions differ from the plan.
