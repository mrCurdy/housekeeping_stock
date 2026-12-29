# 171 — The menu opens and closes in the amorphous style

| Type   | Severity | Area | Size | Status | Depends on | Reported        |
| ------ | -------- | ---- | ---- | ------ | ---------- | --------------- |
| change | P2       | ui   | M    | fixed  | 152, 153   | user 2026-12-28 |

**Kickoff:** `Fix issue 171 (docs/issues/171-menu-amorphous-animation.md) using the fix-issue skill.`

## Problem / request

"Adapt the opening and closing of the menu to the new amorphous animation style too: add inertia and the
outline." Every role, desktop sidebar and phone drawer.

## Evidence

- `client/src/components/layout/AppShell.tsx`: `slide()` / `ladder()`, the CSS slide of #101 / #106
  (500 ms in, 200 ms out)

## Expected

- The menu card grows out of the menu button with a soft outline and returns into it, with inertia (it
  stretches, swings a little past the end). The links follow a little later, one after another.
- Desktop: the full gooey effect, and the page makes room at the same time. Phone: springs without goo,
  and the dim area fades.
- The cube button of #115 stays; its lid moves in time with the menu.
- Shorter than the page switch, one number to tune. Reduced motion: instant. Nothing moves on a reload.
- Text is never blurred, taps are never blocked, fast repeated clicks end in the state of the last one and
  start from where the shape is.

## Plan

1. ui: `MENU_MORPH_MS` in `lib/morph.ts`; `lib/menuMorph.ts` on `flowBoxes`, `gooFilter`, `blurAt`, `bits`' style.
2. ui: `components/layout/Menu.tsx`: the desktop and the phone menu, plays the move when `open` changes.
3. ui: `AppShell`: use it, drop `slide` and `ladder`; the lid's timing from the same number.

## Tests first

- `client/src/components/layout/AppShell.test.tsx`, "AppShell menu morph (#171)": nothing on load; toggle on
  desktop and phone; links one after another; fast toggles; reduced motion; nothing left behind

## Files likely touched

- the above, `client/src/styles/index.css`

## Docs to update

Skill `ui`, `docs/structure.md`, `docs/behaviour.md`.

## Manual check

- Desktop: the menu button, open and close, also fast; reload with the menu open and closed.
- Phone: open, close with the button, the dim area and a link. Dark mode, reduced motion.
- Speed: `MENU_MORPH_MS` in `client/src/lib/morph.ts`.

## Resolution

- `lib/menuMorph.ts` (`playMenu`) + `components/layout/Menu.tsx`, one component for both layouts; `slide()` and
  `ladder()` are gone. The shape starts and ends as the menu button, which stays above it.
- 600 ms both ways + 160 ms for the outline to fade: `MENU_MORPH_MS`. The lid takes the same time.
- Closing, the card is clipped to the shape, so no link floats beside it. Not on opening: it would swallow taps.
- The page's width moves softly without a swing, so its columns don't jump back and forth.
- Tests: "AppShell menu morph (#171)" (5). Looked at frame by frame in headless Chromium, desktop, phone and
  dark, on a throwaway instance; not in Firefox or Safari.
