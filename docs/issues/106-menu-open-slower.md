# 106 — Menu opening animation slower

| Type   | Severity | Area | Size | Status | Depends on | Reported        |
| ------ | -------- | ---- | ---- | ------ | ---------- | --------------- |
| change | P2       | ui   | S    | fixed  | 101        | user 2026-12-28 |

**Kickoff:** `Fix issue 106 (docs/issues/106-menu-open-slower.md) using the fix-issue skill.`

## Problem / request

> «Сделай анимацию меню на открытие помедленнее»

## Evidence

- 101 (b0401ed): `client/src/components/layout/AppShell.tsx` / `styles/index.css`: links 18 ms apart, about
  345 ms in total

## Expected

- Opening takes about 600 ms in total (container and ladder both slower, the step between links clearly
  visible), desktop and phone. Closing stays as is (200 ms). Page content still moves with the sidebar.

## Plan

1. ui (skill `ui`): the open durations and stagger only.

## Tests first

- none (timing only): existing tests stay green.

## Files likely touched

- `client/src/components/layout/AppShell.tsx`, `client/src/styles/index.css`

## Docs to update

Skill `ui` if it states the timing.

## Manual check

☰ on desktop and phone.

## Resolution

Open only, in `AppShell.tsx`: container and scrim 300 → 500 ms; link step 18 → 40 ms, link duration
200 → 320 ms (about 600 ms in total with 8 links). Close unchanged (200 ms). No new tests (timing
only). `index.css` (easing) untouched; skill `ui` states no timing, so no docs change.
