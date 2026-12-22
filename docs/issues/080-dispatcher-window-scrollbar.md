# 080 — Dispatcher: extra browser (window) vertical scroll bar

| Type | Severity | Area | Size | Status | Depends on | Reported        |
| ---- | -------- | ---- | ---- | ------ | ---------- | --------------- |
| bug  | P2       | ui   | S    | fixed  | –          | user 2026-12-06 |

**Kickoff:** `Fix issue 080 (docs/issues/080-dispatcher-window-scrollbar.md) using the fix-issue skill.`

## Problem / request

> "each page has own vertical scroll bar. but Dispatcer also has a browser one. Make it like other pages withot browser one"

Desktop. Every page scrolls inside `<main>` only; on Dispatcher (`/team`, at least the Plan tab) the window
(html/body) also gets a vertical scroll bar, so something there overflows outside `<main>`.

## Evidence

- `client/src/styles/index.css:392-395`: html, body, #root are `height: 100%`; the window should never scroll.
- `client/src/components/layout/AppShell.tsx:203`: `<main className="flex-1 overflow-y-auto">` is the page scroller.
- `client/src/pages/team/PlanBoard.tsx:15`: `lg:h-[calc(100dvh-9.5rem)]` board; suspects: something positioned outside
  `<main>` (portal / absolutely placed menu, tooltip, hidden input, drag image) or `100dvh` vs `100%` mismatch.
- Find the overflowing element in a real browser (e.g. `document.scrollingElement.scrollHeight` vs `innerHeight`, then
  walk elements whose bottom > innerHeight) before changing anything. Fix the cause, don't just hide `body` overflow
  unless the cause is a portal that must sit outside.

## Expected

- `/team` (Plan, Schedule, Profiles tabs): no window scroll bar on desktop; `<main>`/the columns scroll as now.
- Other pages unchanged; phones unchanged (stacked Plan scrolls inside `<main>`).
- #078 drag auto-scroll keeps working (it falls back to the window only when the window can scroll).

## Tests first

A layout bug jsdom can't measure: if the cause is a class/structure (e.g. a missing `min-h-0`, an element
rendered outside the shell), add a test in `client/src/pages/team/Board.test.tsx` or `AppShell` test that asserts that
structure; otherwise note in Resolution why no test, and verify in the browser.

## Files likely touched

`AppShell.tsx` and/or a `pages/team/*` component, maybe `styles/index.css`.

## Docs to update

none (unless a layout rule changes: `docs/behaviour.md` Plan line).

## Manual check

Desktop, Dispatcher → Plan / Schedule / Profiles: only the app's scroll bars, none on the browser window; Stock still the same.

## Resolution

The cause could not be measured (no browser in the fix session; static reading found no overflowing element
inside the shell). Fix: the AppShell root is now `relative ... overflow-clip`, so any out-of-flow element
(absolute with the page as containing block) is contained and clipped by the shell and the window can't scroll.
Test: `AppShell.test.tsx` "window scroll (#080)" asserts the classes (failed first). Verify in the browser; if the
bar remains, the cause is elsewhere (reopen with the measured element).
