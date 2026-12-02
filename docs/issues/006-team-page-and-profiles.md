# 006 — Team page shell + Profiles tab

| Type    | Severity | Area | Size | Status | Depends on | Reported        |
| ------- | -------- | ---- | ---- | ------ | ---------- | --------------- |
| feature | P1       | ui   | M    | fixed  | 005        | user 2026-12-02 |

**Kickoff:** `Fix issue 006 (docs/issues/006-team-page-and-profiles.md) using the fix-issue skill.`

## Problem / request

Stage "Team". Shared decisions for the whole stage: `docs/issues/001-team-rules-and-types.md` → "Stage decisions"; read that section first. UI rules: `ui` + `i18n` skills (all text en/et/ru, semantic colour tokens, no new libraries). The admin needs a new **Team** page (desktop) with tabs **Plan · Schedule · Profiles**.
This issue builds the page, the tabs and the Profiles tab; Plan and Schedule are empty frames for 007–009.

## Evidence

- `client/src/components/layout/AppShell.tsx:36` `NAV` (entries with `perm`), `client/src/App.tsx` lazy routes.
- `client/src/context/stock/mutations.ts` mutation groups (`edit(key, fn)`, `send`); `StockData.team?` from 002 (present for admin).
- Server routes `/team/members` (003).
- Patterns: `pages/Settings.tsx` + `pages/settings/*Card.tsx` (PIN form with 400 "PIN taken"), `components/ui/`.

## Expected

- NAV entry **Team** (`/team`, `perm: 'team'`, a people icon from the existing icon set), after Cleaning, before Settings.
- `pages/Team.tsx` with tabs; the tab is in the URL (`/team`, `/team/schedule`, `/team/profiles`) so a reload keeps it.
  Plan tab: a 3-column frame (Library · Day · Team members) with headings and empty states only.
- **Profiles tab** (`pages/team/Profiles.tsx`): list of members (name, "Archived" mark), add member (name + 4-digit PIN),
  rename inline, change PIN, archive/unarchive (confirm), delete (confirm; a 409 shows "has history, archive instead").
  PIN taken (400) → message naming who has it (role name, or "another team member").
- `teamMutations` group in `context/stock/mutations.ts` (`addMember`, `renameMember`, `setMemberArchived`,
  `setMemberPin`, `removeMember`, `moveMember`), optimistic like the neighbours; PIN calls `await` and show their own error.

## Plan

1. `ui` skill ("A feature end to end", "Page files"). Route + NAV + `nav.team` text.
2. `teamMutations` + `mutations.test.ts` cases.
3. Profiles tab components; texts under `team.*` in en/et/ru (`i18n` skill).
4. `Roles.test.tsx`: Team only for admin.

## Tests first

- `client/src/pages/Team.test.tsx`: "admin sees tabs and switches by URL"; "Profiles: add member sends POST and shows it";
  "PIN taken shows who has it"; "delete 409 shows archive hint".
- `client/src/Roles.test.tsx`: "Team NAV only for admin; housekeeper redirected from /team".

## Files likely touched

- `client/src/pages/Team.tsx`, `client/src/pages/team/Profiles.tsx`, `App.tsx`, `components/layout/AppShell.tsx`,
  `context/stock/mutations.ts`, `i18n/{en,et,ru}.ts`, tests

## Docs to update

`ui` skill "Page files" (Team); `docs/structure.md` (new files, "Where to change X" row for Team UI); `docs/behaviour.md` Pages: `/team`.

## Manual check

Desktop, admin: open Team → Profiles, add "Anna" PIN 2001 and "Maria" PIN 2002; try PIN 1111 (taken by housekeeper);
rename, archive, unarchive; reload keeps the tab; all three languages.

## Resolution

- NAV **Team** (`/team`, `perm: 'team'`, `Users` icon) after Cleaning; route `team/:tab?` in `App.tsx`.
- `pages/Team.tsx`: `Tabs` Plan · Schedule · Profiles, the tab from the URL (`/team` = Plan); unknown tab → Plan.
  `pages/team/PlanBoard.tsx`: the 3-column frame (Library · Day · Team members) with empty states; Schedule is an empty state.
- `pages/team/Profiles.tsx`: list (grip reorder, rename in place, "Archived" badge), Change PIN dialog, Archive/Unarchive
  (neutral confirm), Delete (red confirm; 409 → toast "… has task history. Archive the profile instead."), Add member form.
  A 400 with `details.pinTakenBy` → `team.profiles.takenBy[admin|housekeeper|reception|member]`.
- `teamMutations` (`addMember`, `renameMember`, `setMemberArchived`, `setMemberPin`, `removeMember`, `moveMember`).
- Texts `nav.team`, `team.*` in en/et/ru.
- Tests (seen failing first): `pages/Team.test.tsx` (6: tabs by URL ×2, add, PIN taken, delete 409, archive),
  `Roles.test.tsx` (Team in the admin NAV; housekeeper redirected from /team), `mutations.test.ts` (2 team cases).
- Differs from the plan: `removeMember` is not optimistic: it waits for the server (a 409 is expected for members with
  history), then removes the row; it throws so the page shows the archive hint. `addMember` also waits (it needs the PIN check).
