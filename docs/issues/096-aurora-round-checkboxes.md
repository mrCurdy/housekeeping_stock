# 096 — Aurora: round checkboxes with a themed tick

| Type   | Severity | Area | Size | Status | Depends on | Reported        |
| ------ | -------- | ---- | ---- | ------ | ---------- | --------------- |
| change | P2       | ui   | S    | fixed  | 095        | user 2026-12-28 |

**Kickoff:** `Fix issue 096 (docs/issues/096-aurora-round-checkboxes.md) using the fix-issue skill.`

## Problem / request

> «поправь квадратики для галочек в чеклисте. Сделай их круглыми и саму галочку так же в стиль и палитру»

Only in Aurora. Apply to every checkbox so the theme is consistent.

## Evidence

- Native checkboxes: `pages/checklist/TaskList.tsx:140`, `pages/checklist/TaskNote.tsx:49`,
  `pages/settings/RolesCard.tsx:76`, `components/ui/Checkbox.tsx:19`

## Expected

- Aurora: round; unchecked = white with a thin grey border; checked = lime fill (`--primary-soft`) with a
  near-black tick (`--fg`), lime/dark edge visible on white. Focus ring, disabled and the current size/tap
  area stay. Works in Chrome, Firefox and iOS Safari.
- Light and dark keep the native checkbox.

## Plan

1. ui (skill `ui`): one `[data-theme='aurora'] input[type='checkbox']` rule (`appearance: none`, mask or
   border tick) in `styles/index.css`; no per-page changes.

## Tests first

- none meaningful in jsdom (CSS only): existing tests stay green.

## Files likely touched

- `client/src/styles/index.css`

## Docs to update

None.

## Manual check

Aurora: Checklist tick/untick, task note, Settings roles; phone; light and dark unchanged.

## Resolution

One `[data-theme='aurora'] input[type='checkbox']` block in `client/src/styles/index.css` (no page
changes): round, grey border on white; ticked = `--primary-soft` with a darker lime edge and a
near-black SVG tick (works in Firefox, which has no `::before` on inputs); disabled is faded.
CSS only, so no new test; full check green.
