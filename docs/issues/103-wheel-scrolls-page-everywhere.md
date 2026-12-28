# 103 — The wheel scrolls the page over the menu and the top bar too

| Type | Severity | Area | Size | Status | Depends on | Reported        |
| ---- | -------- | ---- | ---- | ------ | ---------- | --------------- |
| bug  | P2       | ui   | S    | open   | 101, 102   | user 2026-12-28 |

**Kickoff:** `Fix issue 103 (docs/issues/103-wheel-scrolls-page-everywhere.md) using the fix-issue skill.`

## Problem / request

> «я хочу что бы скролл реагировал по всей странице, сейчас он не схватывает в зоне меню и в топбаре»

Desktop, every page and theme.

## Evidence

- `client/src/components/layout/AppShell.tsx`: only the content area scrolls; header and sidebar are
  outside it, so a wheel over them does nothing

## Expected

- A wheel over the header or the desktop sidebar scrolls the page as if it were over the content.
- A sidebar that itself overflows (low window) scrolls first, then the page. Open dialogs, dropdowns,
  popovers and the phone drawer don't scroll the page behind. Ctrl+wheel zoom and Shift+wheel unchanged.
- The header fade of 102 keeps working.

## Plan

1. ui (skill `ui`): in `AppShell`, either make the whole shell the scroll path or forward the wheel to the
   page's scroll container (handle `deltaMode`). Prefer the simplest that keeps existing tests green.

## Tests first

- `AppShell.test.tsx`: "a wheel over the header or menu scrolls the page"

## Files likely touched

- `client/src/components/layout/AppShell.tsx`, `AppShell.test.tsx`

## Docs to update

None, unless a rule is added.

## Manual check

Desktop: wheel over ☰ bar and menu on /stock, /rooms; low window.

## Resolution

_(filled by the fixer)_
