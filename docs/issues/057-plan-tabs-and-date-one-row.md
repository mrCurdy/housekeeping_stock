# 057 — Team: tabs and the date switcher on one row

| Type   | Severity | Area | Size | Status | Depends on | Reported        |
| ------ | -------- | ---- | ---- | ------ | ---------- | --------------- |
| change | P2       | ui   | S    | fixed  | 056        | user 2026-12-03 |

**Kickoff:** `Fix issue 057 (docs/issues/057-plan-tabs-and-date-one-row.md) using the fix-issue skill.`

## Problem / request

> "make those two elements on one row"

Screenshot (desktop, dark, admin, Team → Plan): the tabs "Plan · Schedule · Profiles" on one row, the
date switcher "‹ Thu, 3 Dec 2026 › Today" alone on the row below, right-aligned. Wasted height.

## Evidence

- `client/src/pages/Team.tsx:50-54`: `<Tabs items=…>` renders the tab list, then the tab content.
- `client/src/pages/team/PlanBoard.tsx:13-15`: `<div className="flex justify-end"><DateSwitcher /></div>` as the first line of the Plan content.
- `PlanBoard.tsx:16`: board height `lg:h-[calc(100dvh-12rem)]`, sized for the extra row.

## Expected

- Desktop: tabs on the left, the date switcher on the right of the same row (only on the Plan tab; Schedule/Profiles as now).
- The board gains that row's height (adjust the `calc`, so the columns still end at the bottom of the window without page scroll).
- Phone / narrow: may wrap to two rows (date switcher under the tabs), nothing overlaps.

## Plan

1. `ui` skill: give `Tabs` (`components/ui/`) an optional trailing slot for the list row (e.g. `aside?: ReactNode`), or render the switcher in `Team.tsx` next to the tab list for `tab === 'plan'`; pick the smaller change. Remove the row from `PlanBoard`, fix the height `calc`.

## Tests first

- `client/src/pages/Team.test.tsx`: "on Plan the date switcher shares the row with the tabs" (the switcher is inside the tab-list row container / not inside the Plan panel); "Schedule has no date switcher in that row" if it doesn't have one today.

## Files likely touched

- `client/src/pages/Team.tsx`, `client/src/pages/team/PlanBoard.tsx`, maybe `client/src/components/ui/Tabs.tsx`, `Team.test.tsx`

## Docs to update

`docs/behaviour.md` Team → Plan layout line if it mentions the switcher; `ui` skill if `Tabs` gets a new prop.

## Manual check

Desktop Plan: tabs left, date right, same row; the columns reach the window bottom without page scroll. Schedule/Profiles unchanged. Phone width: wraps cleanly.

## Resolution

`Tabs` got an optional `aside` slot (right of the tab strip, wraps under it when narrow). `Team.tsx` passes
`DateSwitcher` as `aside` on the Plan tab only; `PlanBoard` lost its switcher row and the board height
`calc` went from 12rem to 9.5rem. Test: "Plan: the date switcher shares the row with the tabs; Schedule
has none" (failed first: the switcher was in the panel). No behaviour.md change (it doesn't mention it).
