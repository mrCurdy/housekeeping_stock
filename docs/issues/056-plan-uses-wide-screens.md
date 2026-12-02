# 056 — Plan board uses the free width on wide screens; library titles not cut

| Type   | Severity | Area | Size | Status | Depends on | Reported        |
| ------ | -------- | ---- | ---- | ------ | ---------- | --------------- |
| change | P2       | ui   | S    | fixed  | –          | user 2026-12-03 |

**Kickoff:** `Fix issue 056 (docs/issues/056-plan-uses-wide-screens.md) using the fix-issue skill.`

## Problem / request

> "if there enough width, you can make columns wider to fit titles"

Screenshot (desktop 1920 px, dark, admin, sidebar hidden, Team → Plan, Russian task names): the three
columns sit in a centred 1280 px box with ~190 px empty on each side; library titles are cut
("Утренний ресеп…", "Вечерний ресеп…") next to the + ✎ 🗑 buttons, descriptions cut to one line.

## Evidence

- `client/src/components/layout/AppShell.tsx:196`: every page in `mx-auto max-w-7xl` (1280 px).
- `client/src/pages/team/PlanBoard.tsx:16`: `lg:grid-cols-[1fr_1fr_1.4fr]`.
- `client/src/pages/team/Library.tsx:134, 141`: title and description `truncate` (one line).

## Expected

- The Plan board (only this page; other pages keep 1280 px) grows with the window: wider columns on wide screens (e.g. up to ~1920 px content, no cap needed beyond the window).
- Library card title wraps to at most 2 lines (`line-clamp-2`, like Day cards after #047) instead of a one-line cut; description stays one line.
- Phones and ≤ 1280 px windows look as now.

## Plan

1. `ui` skill: let a page opt out of the 1280 px cap (e.g. `AppShell` uses a wider/no max width for `/team` Plan, or a `wide` route handle / layout prop; pick the simplest without per-page redirects). Only Plan (`/team`) gets it.
2. `Library.tsx:134`: `truncate` → `line-clamp-2` with `min-w-0` so the buttons stay right.

## Tests first

- `client/src/pages/team/Library.test.tsx`: "a long library title wraps (line-clamp-2, not truncate)".
- `client/src/components/layout/AppShell.test.tsx`: "the Team plan page is not capped at max-w-7xl; Stock is".

## Files likely touched

- `client/src/components/layout/AppShell.tsx`, `client/src/pages/team/Library.tsx`, the two tests.

## Docs to update

`docs/behaviour.md` (Team → Plan layout line) · `docs/structure.md` AppShell line if a "wide page" option is added.

## Manual check

Desktop 1920 px, sidebar hidden and shown: Plan columns fill the width; Russian library titles fully readable (2 lines max). Stock/Settings still centred 1280 px. Phone: unchanged.

## Resolution

`AppShell` drops `max-w-7xl` when the path is exactly `/team` (Plan); Schedule/Profiles and all other pages keep it.
Library card title: `truncate` → `line-clamp-2 min-w-0`; description stays one line.
Tests: AppShell.test.tsx (width cap), Library.test.tsx (line-clamp-2), both failed first.
