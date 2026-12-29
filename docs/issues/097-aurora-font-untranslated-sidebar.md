# 097 — Aurora: Plus Jakarta Sans, calm "untranslated" colour, rounded desktop menu

| Type   | Severity | Area | Size | Status | Depends on | Reported        |
| ------ | -------- | ---- | ---- | ------ | ---------- | --------------- |
| change | P2       | ui   | S    | fixed  | 096        | user 2026-12-28 |

**Kickoff:** `Fix issue 097 (docs/issues/097-aurora-font-untranslated-sidebar.md) using the fix-issue skill.`

## Problem / request

> «замени оранжевый на какой то отличный от основного но нейтральный. так же поищи максимально похожий
> шрифт для кириллицы» · «на десктопе скругли правые края меню и сам контейнер не продолжай до конца
> вниз, закончи его по содержимому»

Only in Aurora. Screenshot (desktop): the white sidebar is a square column running to the bottom edge.

## Evidence

- `client/src/styles/index.css` aurora block: `--font-user` is Manrope first; no `--untranslated`
  (orange item/group names, e.g. /rooms Status card titles, admin only)
- `client/index.html`: Google Fonts link (Inter, Manrope)
- `client/src/components/layout/AppShell.tsx` desktop `<aside>`: full height, `border-r`

## Expected

- Font: `'Plus Jakarta Sans', 'Manrope', 'Inter'`: Latin and digits from Jakarta, Cyrillic falls back to
  Manrope (decided after comparing: Jakarta has no basic Cyrillic).
- `--untranslated` = a muted slate blue-grey (≈ oklch(0.48 0.07 260)), ≥ 4.5:1 on white, visibly not `--fg`.
- Desktop sidebar: right corners rounded (both), height ends with its content (no full-height column, the
  gradient shows below and behind the corners), no stray border line; a long menu on a low window still
  scrolls. Phone drawer, light and dark unchanged.

## Plan

1. ui (skill `ui`): font link, two tokens in the aurora block, `aurora:` classes on the desktop `<aside>`.

## Tests first

- none meaningful in jsdom (CSS only): existing tests stay green.

## Files likely touched

- `client/index.html`, `client/src/styles/index.css`, `client/src/components/layout/AppShell.tsx`

## Docs to update

Skill `ui` if it names the Aurora font, else none.

## Manual check

Aurora desktop: menu card, hide/show with ☰; Russian and English fonts; light and dark unchanged.

## Resolution

Aurora only: font stack Plus Jakarta Sans → Manrope → Inter (link in `index.html`),
`--untranslated: oklch(0.48 0.07 260)`, and `aurora:` classes on the desktop `<aside>`
(content height, `max-h-full` with scroll, rounded right corners, no border).
No new tests (CSS only). Updated `docs/behaviour.md` and the `ui` skill.
