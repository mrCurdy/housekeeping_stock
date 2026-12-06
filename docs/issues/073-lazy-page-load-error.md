# 073 — Lazy page fails to load: raw "Unexpected Application Error" screen

| Type | Severity | Area | Size | Status | Depends on | Reported        |
| ---- | -------- | ---- | ---- | ------ | ---------- | --------------- |
| bug  | P1       | ui · i18n | M | fixed | – | user 2026-12-06 |

**Kickoff:** `Fix issue 073 (docs/issues/073-lazy-page-load-error.md) using the fix-issue skill.`

## Problem / request

> time to time I see this message, but after refresh, it dissapears Unexpected Application Error!
> Failed to fetch dynamically imported module: http://localhost:5173/src/pages/Team.tsx?t=1796510449141

A lazy page's `import()` fails when the module behind an already-open tab changed: in dev after an
HMR update (`?t=` timestamp), in production after a deploy (old hashed chunks are gone). Nothing
catches it, so React Router shows its developer error screen. Any role, any lazy page.

## Evidence

- `client/src/App.tsx:16`: `page()` just awaits `load()`; a rejected import propagates.
- `client/src/App.tsx:23-47`: no `errorElement` / `ErrorBoundary` on the root route → default dev screen.
- No `vite:preloadError` listener in `client/src/main.tsx`.

## Expected

- A failed dynamic import (`Failed to fetch dynamically imported module`, `Importing a module script failed`,
  `error loading dynamically imported module`, or `vite:preloadError`) reloads the page once by itself.
  Guard with a sessionStorage timestamp: no second automatic reload within ~10 s (no reload loop).
- If it still fails, or for any other route error: a friendly in-app screen (semantic tokens, inside the
  layout where possible) with a short message and a "Reload" button. Text in en/et/ru.
- Never the React Router "Hey developer" screen.

## Plan

1. `ui`: new `client/src/components/layout/RouteError.tsx` (uses `useRouteError`): chunk-load error →
   guarded `location.reload()`; otherwise render the message + Reload button. Small pure helpers
   `isChunkLoadError(err)` and `reloadOnce()` in the same file (or `lib/`), exported for tests.
2. `App.tsx`: `ErrorBoundary: RouteError` on the root route (and on the children so the AppShell nav stays).
3. `main.tsx`: `window.addEventListener('vite:preloadError', …)` → `event.preventDefault(); reloadOnce()`.
4. `i18n`: `errors.pageLoad` title/text + `errors.reload` button in en/et/ru.
5. Docs: `docs/structure.md` file map (new file); `docs/behaviour.md` one line on chunk-load reload.

## Tests first

- `client/src/components/layout/RouteError.test.tsx`:
  - "isChunkLoadError recognises the browsers' dynamic-import messages and not other errors"
  - "a chunk-load error reloads the page once, not twice within 10 s" (mock `location.reload`, sessionStorage)
  - "a non-chunk route error shows the message and a Reload button" (memory router, a loader/lazy that throws)

## Files likely touched

- `client/src/App.tsx`, `client/src/main.tsx`, `client/src/components/layout/RouteError.tsx` (+ test)
- `client/src/i18n/{en,et,ru}.ts`

## Docs to update

`docs/structure.md` (new file) · `docs/behaviour.md` (client/general section) · skill `ui` if it lists layout files.

## Manual check

`npm run dev`, open Dispatcher (Team) page, edit/save `client/src/pages/Team.tsx` in another window,
navigate away and back: page reloads silently or shows the friendly Reload screen, never the dev error.

## Resolution

`RouteError.tsx` (`isChunkLoadError`, `reloadOnce` with a 10 s sessionStorage guard, friendly screen with Reload button).
`App.tsx`: `ErrorBoundary: RouteError` on the root route and on a pathless group around the pages (nav stays).
`main.tsx`: `vite:preloadError` listener calls `reloadOnce()`. Text `errors.pageLoadTitle/pageLoad/reload` in en/et/ru.
Tests: `RouteError.test.tsx` (3, failed first: module missing).
