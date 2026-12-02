# 027 — Rename the Cleaning page to "General cleaning"

| Type   | Severity | Area | Size | Status | Depends on | Reported                      |
| ------ | -------- | ---- | ---- | ------ | ---------- | ----------------------------- |
| change | P2       | i18n | S    | fixed  | 026        | user 2026-12-02 (manual test) |

**Kickoff:** `Fix issue 027 (docs/issues/027-rename-cleaning-to-general-cleaning.md) using the fix-issue skill.`

## Problem / request

The user: "rename the Cleaning page to General cleaning, because I only register general cleanings there."
Text only (`i18n` skill); the route `/cleaning`, the `cleaning` permission and code names stay.

## Evidence

- `client/src/i18n/en.ts:58` `nav.cleaning: 'Cleaning'`, `:361` `cleaning.title: 'Cleaning'`, `:425` the permission
  `{ name: 'General cleaning', hint: 'Mark rooms cleaned on the Cleaning page.' }`.
- `et.ts:53` `'Koristus'`, `:427` `{ name: 'Suurpuhastus', hint: '… lehel Koristus.' }`; `ru.ts:53` `'Уборка'`, `:437` `{ name: 'Генеральная уборка', hint: '… на странице «Уборка».' }`.
- `client/src/components/layout/AppShell.tsx:45` NAV entry.

## Expected

- Menu entry and page title: **en** "General cleaning", **et** "Suurpuhastus", **ru** "Генеральная уборка" (the same words the
  permission already uses).
- Every text that names the page follows: the permission hints ("… on the General cleaning page" / "… lehel Suurpuhastus" /
  "… на странице «Генеральная уборка»"), and any other `grep -n "Cleaning page\|Koristus\|«Уборка»"` hit that means this page
  (not texts about cleaning in general, e.g. "Cleaned today").
- On a phone the longer menu label fits (no wrap that breaks the nav row; check the NAV item classes, e.g. `truncate`).
- Tests that look up the page by its old name are updated.

## Plan

1. `i18n` skill: change en, then et/ru at the same keys (grep, don't read the files whole). 2. Update tests and docs mentions.

## Tests first

- `client/src/pages/Cleaning.test.tsx` (or `Roles.test.tsx`): "the menu and the page title say General cleaning".

## Files likely touched

- `client/src/i18n/{en,et,ru}.ts`, tests that use the old label, `docs/behaviour.md` (page name)

## Docs to update

`docs/behaviour.md` `/cleaning` heading text; CLAUDE.md/skills only if they quote the visible name.

## Manual check

Menu and page title read "General cleaning" (et "Suurpuhastus", ru "Генеральная уборка"); the phone menu still fits.

## Resolution

Renamed nav.cleaning and cleaning.title in en/et/ru, and the permission hints that name the page. NAV label now `truncate` (icon `shrink-0`). Tests that looked up "Cleaning" (Roles, Cleaning, Rooms) now expect "General cleaning" (failed first). `docs/behaviour.md` heading updated. No plan deviations.
