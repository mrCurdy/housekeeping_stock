# 111 — Clicking "Fomka" shows a random cat for 5 seconds

| Type    | Severity | Area               | Size | Status | Depends on | Reported        |
| ------- | -------- | ------------------ | ---- | ------ | ---------- | --------------- |
| feature | P2       | server · ui · i18n | M    | fixed  | 110        | user 2026-12-28 |

**Kickoff:** `Fix issue 111 (docs/issues/111-fomka-click-random-cat.md) using the fix-issue skill.`

## Problem / request

> «при нажатии на фомка открывалась небольшая картинка котика на 5 секунд. рандомная» · «да, бери с
> cataas.com картинка должна приезжать сверху и держаться в левом верхнем углу. держатся 5 сек и уезжать
> обратно»

Every role. Decision (user): images come from cataas.com.

## Evidence

- `client/src/components/layout/AppShell.tsx:358` `Brand`: a link home
- `server/src/app.ts:36` helmet CSP: images only from `'self'`/`data:`

## Expected

- "Fomka" is a button (accessible name in en/et/ru), no longer a link home.
- A click shows a small random cat picture (`https://cataas.com/cat`, a new one every click) sliding down
  from above to the top-left corner, staying 5 s after it has loaded, then sliding back up. Above the page,
  blocks nothing else; phone and desktop; no motion with reduced motion (appear / disappear).
- A click while shown: a new cat, the 5 s restart. Offline or a load error: nothing shown, no toast.
- Nothing is requested from cataas.com before the click. The request carries no referrer and no cookies.
- CSP: only `img-src` gains `https://cataas.com` (helmet's other defaults unchanged).

## Plan

1. server: `img-src` in the helmet directives.
2. ui (skill `ui`): component for the button and the popup; `referrerPolicy="no-referrer"`,
   `crossOrigin="anonymous"` if cataas allows it; timers cleared on unmount.
3. i18n (skill `i18n`): button label and picture alt.

## Tests first

- `server/tests/api.test.ts` (or a new file): "the CSP allows images from cataas.com and nothing else new"
- `AppShell.test.tsx`: "clicking Fomka shows a cat for 5 seconds, a second click brings a new one, nothing
  is loaded before the click" (fake timers)

## Files likely touched

- `server/src/app.ts`, `client/src/components/layout/AppShell.tsx` (+ a component), `client/src/i18n/*`

## Docs to update

`docs/behaviour.md` (header; the app's one external image source) · `docs/structure.md` · skill `ui`.

## Manual check

Click "Fomka" (server restarted for the CSP), phone and desktop, offline.

## Resolution

`CatButton.tsx` replaces the `Brand` home link; the picture is portalled to `body`, hidden until loaded.
`img-src` gains `https://cataas.com`; texts `nav.showCat`/`nav.catAlt`. cataas sends `Access-Control-Allow-Origin: *`, so `crossOrigin="anonymous"` is used.
Tests: CSP test in `api.test.ts`, two cat tests in `AppShell.test.tsx`; tests that found the "Fomka" link now find the button.
