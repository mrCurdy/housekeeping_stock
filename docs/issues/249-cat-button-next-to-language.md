# 249 — "Fomka" is plain text; a cat button next to the language switch

| Type   | Severity | Area      | Size | Status | Depends on | Reported        |
| ------ | -------- | --------- | ---- | ------ | ---------- | --------------- |
| change | P2       | ui · i18n | S    | fixed  | –          | user 2026-12-28 |

**Kickoff:** `Fix issue 249 (docs/issues/249-cat-button-next-to-language.md) using the fix-issue skill.`

## Problem / request

For every role: the app name "Fomka" must no longer be clickable. Next to the language switch there is
a cat-head icon that shows random cat pictures from the internet (the user's choice). Replaces #111/#113's
"click the name (or the phone title) and a cat slides in for 5 s".

## Evidence

- `client/src/components/layout/CatButton.tsx`: the name is the button; on a phone it covers the page title.
- `server/src/app.ts`: `img-src` already allows `https://cataas.com` only (no change).

## Expected

- "Fomka" is plain text (no button, hover, focus or pointer); the phone title is not clickable either.
- A cat icon button left of the language switch opens a `Modal` with one cat, "Another cat", a loading
  state, and on failure a message with "Try again".
- Nothing is asked of cataas.com before the window opens; no referrer, no cookies; cache-busted URL.
- The picture keeps its proportions and fits a phone screen.

## Plan

1. `ui` + `i18n`: `CatButton` becomes the icon button and its window; `AppShell` draws the name itself.
2. Docs.

## Tests first

- `client/src/components/layout/AppShell.test.tsx`: the name is no button; the cat button opens the
  window (loading, picture, another, error and retry, nothing loaded before).

## Files likely touched

- `client/src/components/layout/CatButton.tsx`, `AppShell.tsx`, `client/src/i18n/{en,et,ru}.ts`, tests

## Docs to update

`docs/behaviour.md` (Header, Windows) · `docs/structure.md` (`components/layout/`).

## Manual check

Each role, desktop and phone: "Fomka" does nothing; cat button → window with a cat; "Another cat"
changes it; offline → message and "Try again".

## Resolution

`CatButton` is now an icon button (lucide `Cat`, already a dependency) with a `Modal`; `AppShell`
draws the name as a plain `span`. Source stays cataas.com (CSP unchanged). Tests: `AppShell.test.tsx`
(seen failing first); role and morph tests use the new button. Nobody loses a way home: the name was
not a link since #111. On a 390 px phone the page title has 40 px less room and truncates sooner.

**Follow-up (phone titles):** the cat button cut page titles at 390 px ("Inventory c..."). On a phone
the header buttons are now 32 x 40 px, the language button shows only its code, and the title is
`text-sm` on up to two lines. Checked in Chromium at 360 and 390 px, en/et/ru, every page: no title
is cut. No automated test (jsdom has no layout).
