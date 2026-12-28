# 102 — Content dissolves under the header when scrolling

| Type   | Severity | Area | Size | Status | Depends on | Reported        |
| ------ | -------- | ---- | ---- | ------ | ---------- | --------------- |
| change | P2       | ui   | S    | fixed  | –          | user 2026-12-28 |

**Kickoff:** `Fix issue 102 (docs/issues/102-header-fade-edge.md) using the fix-issue skill.`

## Problem / request

> «на всех страницах где применимо, сделай при прокрутке границу так что элементы как будто под ней
> растворяются. Типо градиент прозрачности небольшой высоты.»

Screenshot (Aurora, /stock): a card scrolled under the transparent header is cut by a hard straight edge.

## Evidence

- `client/src/components/layout/AppShell.tsx`: the header and the scrolling `main` area

## Expected

- All themes, every page: once scrolled, content fades to transparent over about 24 px below the header
  (a transparency mask, so it works over the Aurora gradient; not a painted band).
- At the top of the page nothing is faded. Areas with their own scroll under the header (Plan board
  columns) keep working; dialogs, toasts, popovers, drawer and fixed celebration layers are not faded or
  clipped; sticky bands (My day score) stay readable.

## Plan

1. ui (skill `ui`): mask on the page's scroll container, switched on when `scrollTop > 0`.

## Tests first

- App/AppShell test: "the fade is on only after the page is scrolled".

## Files likely touched

- `client/src/components/layout/AppShell.tsx`, `client/src/styles/index.css`

## Docs to update

Skill `ui` (the utility).

## Manual check

Scroll /stock, /rooms, /my-day, Dispatcher on desktop and phone.

## Resolution

`AppShell`'s `main` gets `data-scrolled` once scrolled; the `fade-top` utility masks its top 1.5 rem.
Elements marked `data-no-fade` (My day score band, `Salute`, `TopicSheet`) switch the mask off, so they
are never faded or clipped: My day therefore has no fade while the band is shown. The Rooms and
Inspection side panels now stick at `top-6`, below the fade. Test in `AppShell.test.tsx`.
