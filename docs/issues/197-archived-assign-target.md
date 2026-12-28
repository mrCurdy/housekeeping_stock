# 197 — An archived member is offered as an assign target

| Type | Severity | Area | Size | Status | Depends on | Reported    |
| ---- | -------- | ---- | ---- | ------ | ---------- | ----------- |
| bug  | P2       | ui   | S    | fixed  | –          | H16 testing |

**Kickoff:** `Fix issue 197 (docs/issues/197-archived-assign-target.md) using the fix-issue skill.`

## Problem / request

An archived member who still has tasks on a day keeps a tab there. While it is open the Day cards show "→ Assign to <name>" (and the panel stepper and drops target them); the server answers 400 "This member is archived" and the board reloads with an error.

## Evidence

- `client/src/pages/team/Board.tsx`: `target={active}` is not filtered (menus use `targets = columns.filter((m) => !m.archived)`).
- `server/src/routes/team.ts` `assertActiveMember` refuses them.

## Expected

No assign control, stepper "+" or drop gives a task to an archived member; unassigning from them still works.

## Plan

1. ui: pass no `target` for an archived member; in `MemberPanel` / `MemberTabs` block adding and dropping for them.

## Tests first

- `client/src/pages/harden.dispatcher.test.tsx`: "#197: an archived member is not offered as an assign target" (now `it.fails`; turn it back into `it`)

## Files likely touched

- `client/src/pages/team/Board.tsx`, `MemberTabs.tsx`, `MemberPanel.tsx`

## Docs to update

`docs/behaviour.md` (`/team`, Team members).

## Manual check

Archive a member with a task today, open their tab on Plan.

## Resolution

Archive a member with a task today, open their tab: nothing can be added, unassign works
