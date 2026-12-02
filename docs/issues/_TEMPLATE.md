# NNN — <short title>

| Type                   | Severity | Area                                          | Size | Status | Depends on | Reported        |
| ---------------------- | -------- | --------------------------------------------- | ---- | ------ | ---------- | --------------- |
| bug / feature / change | P0/P1/P2 | shared · server · db · auth · ui · i18n · ops | S/M  | open   | –          | user YYYY-MM-DD |

**Kickoff:** `Fix issue NNN (docs/issues/NNN-slug.md) using the fix-issue skill.`

## Problem / request

What is wrong or wanted, and for which role (admin, housekeeper, reception), in 2–4 sentences.
Screenshots are temporary: describe what they show (page, role, language, phone or desktop).

## Evidence

- `path/file.ts:123`: what the code does now
- Request/response or UI path, e.g. Counter → item row → "+" on a phone

## Expected

The behaviour after the fix, concretely (what is shown, stored, which status code).

## Plan

Numbered, in the CLAUDE.md layer order (shared → Db → route → StockContext → page → i18n → docs).
Name the skill per layer (`sqlite-db`, `auth`, `ui`, `i18n`) and the CLAUDE.md rules that bite here.

1. …

## Tests first

The failing test(s) the fixer writes before the code, with file and case name:

- `server/tests/<feature>.test.ts`: "…"
- `client/src/pages/<Page>.test.tsx`: "…"

## Files likely touched

- `…`

## Docs to update

`docs/structure.md` (files, routes) · `docs/behaviour.md` (section …) · skill `…` · or "none".

## Manual check

What the user should try by hand afterwards (role, page, phone width, language).

## Resolution

_(filled by the fixer: what changed, tests added, decisions that differ from the plan)_
