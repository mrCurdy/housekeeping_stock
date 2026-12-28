# 195 — A task description cleared in the editor comes back

| Type | Severity | Area   | Size | Status | Depends on | Reported    |
| ---- | -------- | ------ | ---- | ------ | ---------- | ----------- |
| bug  | P1       | shared | S    | fixed  | –          | H16 testing |

**Kickoff:** `Fix issue 195 (docs/issues/195-task-description-clear.md) using the fix-issue skill.`

## Problem / request

The admin clears a library task's description and saves. The old text stays on the library card and on My day, and the editor shows it again. A task created in the current UI language can never lose its description.

## Evidence

- `shared/src/team.ts` `retitleTemplate`: with `lang` only the language version is written; an empty one is dropped by `cleanNames`, the base `description` stays.
- `localizeTask` then falls back to that base (`own(...) || task.description`).

## Expected

Clearing the description in the language the task was written in leaves no description there. Titles can't be empty, so only descriptions are affected.

## Plan

1. shared: in `retitleTemplate` / `localizeTask`, decide what an emptied description means (e.g. clear the base too when it equals the version being cleared); test the rule in `shared/src/team.test.ts`.
2. Check the client's optimistic `editTemplate` shows the same.

## Tests first

- `server/tests/harden.dispatcher.test.ts`: "#195: a task description cleared in the editor stays cleared" (now `it.fails`; turn it back into `it`)

## Files likely touched

- `shared/src/team.ts`

## Docs to update

`docs/behaviour.md` (Library tasks #055).

## Manual check

Plan, Library: clear a description, save, reopen the task (en and ru).

## Resolution

Fixed: `retitleTemplate` with `lang` and an empty description also clears the base (kept when another language's version equals it); `localizeTask` no longer falls back to a day copy's own description when the template's base is empty. Tests: the H16 repro and two rules in `shared/src/team.test.ts`. The client's optimistic edit uses the same function.
