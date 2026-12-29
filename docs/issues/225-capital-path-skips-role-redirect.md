# 225 — A path in another letter case skips the role redirect

| Type | Severity | Area | Size | Status | Depends on | Reported       |
| ---- | -------- | ---- | ---- | ------ | ---------- | -------------- |
| bug  | P2       | ui   | S    | fixed  | –          | H19 2026-12-28 |

**Kickoff:** `Fix issue 225 (docs/issues/225-capital-path-skips-role-redirect.md) using the fix-issue skill.`

## Problem / request

A role that may not open a page still gets it when the address has other capitals (`/Settings`, `/Team`, `/Stock`). React Router matches routes ignoring case, `AppShell` compares `NAV` paths exactly, so no entry is found and nothing is blocked. The server guards still refuse the changes; the user sees the page and its controls.

## Evidence

- `client/src/components/layout/AppShell.tsx` `pageIndex`: `pathname === n.to || pathname.startsWith(`${n.to}/`)` is case-sensitive.
- `client/src/App.tsx`: routes have no `caseSensitive`, the default ignores case.
- Housekeeper opening `/Settings` stays there and sees the Settings page.

## Expected

A housekeeper opening `/Settings`, `/Team` or `/Stock` ends up on their home page, like the lower-case path.

## Plan

1. ui: in `AppShell` compare the lower-cased (and decoded) pathname, or ask the router which route matched. The same for the slide index and the `/team` width check.
2. Keep `?key=` links (`/?key=`, `/counter?key=`) as they are.

## Tests first

- `client/src/harden.roles.test.tsx`: "#225: a housekeeper opening %s is sent home too"

## Files likely touched

- `client/src/components/layout/AppShell.tsx`

## Docs to update

none

## Manual check

Housekeeper, address bar: /Settings goes to Inventory count.

## Resolution

`AppShell` compares `NAV` paths (redirect, slide index, `/team` width) with the decoded, lower-cased
pathname, as the router matches it. `harden.roles.test.tsx`: the `it.fails` flipped, plus `/%53ettings`.
