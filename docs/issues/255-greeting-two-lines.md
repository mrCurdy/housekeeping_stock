# 255 — Header greeting wraps badly: two deliberate lines

| Type | Severity | Area      | Size | Status | Depends on | Reported        |
| ---- | -------- | --------- | ---- | ------ | ---------- | --------------- |
| bug  | P2       | ui · i18n | S    | fixed  | –          | user 2026-12-28 |

**Kickoff:** `Fix issue 255 (docs/issues/255-greeting-two-lines.md) using the fix-issue skill.`

## Problem / request

"Проверь перевод приветствия. Сделай в две строчки, вверху приветствие, внизу имя. Адаптируй размер
шрифта под высоту бара." On a 375 px phone `/my-day` shows "Good evening, Оксана / Д" since the cat
button (#249).

## Evidence

- `client/src/pages/MyDay.tsx:122`: one title string, greeting and name.
- `client/src/components/layout/PageHeader.tsx`: `max-md:line-clamp-2` wraps it anywhere.

## Expected

- Greeting (smaller) above, name below, inside the 56 px header at 360–390 px and desktop; each line
  truncates with an ellipsis. No visible comma; the heading is still read as "greeting, name".
- Greetings checked in en/et/ru and at the time boundaries. The name is not translated.

## Tests first

- `client/src/pages/MyDay.test.tsx`: "greeting and name on their own lines", "greeting by the hour".

## Manual check

A member's My day, phone 360 px and desktop, en/et/ru, a long name.

## Resolution

- `PageHeader` got a `kicker` line; My day passes the greeting there and the name as the title. The
  comma is screen-reader only. Greeting strings are plain text in en/et/ru.
- Translations were correct in all three; only the hours changed: 0–4 now says "Good evening"
  (was "Good morning"). Tests in `MyDay.test.tsx`.
