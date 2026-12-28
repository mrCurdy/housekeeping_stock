# 116 — Checklist: no date text on the left; date switcher ends at the card's right edge

| Type   | Severity | Area | Size | Status | Depends on | Reported        |
| ------ | -------- | ---- | ---- | ------ | ---------- | --------------- |
| change | P2       | ui   | S    | fixed  | –          | user 2026-12-28 |

**Kickoff:** `Fix issue 116 (docs/issues/116-checklist-date-row.md) using the fix-issue skill.`

## Problem / request

> «убери дату слева. А кнопку Сегодня закончи на одной вертикали с концом контейнера чек листа»

Screenshot (desktop, ru, Aurora, /checklist): a muted "пн, 28 дек. 2026 г." far left; the date switcher
(‹ date › Сегодня) sits far right, well past the narrower centred checklist card.

## Evidence

- `client/src/pages/Checklist.tsx` page header: description date and `DateSwitcher`, wider than the list column

## Expected

- The left date text is gone (the switcher already shows the date).
- Desktop: the switcher's right edge (the Today button) lines up with the checklist card's right edge.
- Phone: no left date, switcher not broken. Other pages with `DateSwitcher` unchanged.

## Plan

1. ui (skill `ui`): put the header row in the same width container as the list.

## Tests first

- `client/src/pages/Checklist.test.tsx`: "the date is shown once, in the date switcher"

## Files likely touched

- `client/src/pages/Checklist.tsx`, its test

## Docs to update

`docs/behaviour.md` (`/checklist`) if it mentions the date line.

## Manual check

/checklist desktop and phone, ru: one date, right edges aligned.

## Resolution

The page header lost its date description and now sits in the same `max-w-3xl` column as the
cards, so the date switcher ends at their right edge. Test added in `Checklist.test.tsx`.
`docs/behaviour.md` does not mention the date line, so it is unchanged.
