# 157 — Windows, menus and toasts grow out of their trigger and return into it

| Type   | Severity | Area | Size | Status | Depends on    | Reported        |
| ------ | -------- | ---- | ---- | ------ | ------------- | --------------- |
| change | P2       | ui   | M    | fixed  | 153, 156, 171 | user 2026-12-28 |

**Kickoff:** `Fix issue 157 (docs/issues/157-windows-menus-animation.md) using the fix-issue skill.`

## Problem / request

"Extend the animation to every action: … opening windows. So that nothing just appears and disappears any
more" and "I want the interface as alive as possible". Every role, desktop and phone.

## Evidence

- `client/src/components/ui/Modal.tsx`: `open:animate-slide-up`, gone at once on close; many dialogs are simply
  unmounted (`{adding && <RoomDialog />}`)
- `components/ui/Dropdown.tsx`: `animate-fade-in`, gone at once; `Tooltip.tsx`: a plain fade
- `context/ToastContext.tsx`: `animate-slide-up`, gone at once, the others jump
- `components/ui/PhotoViewer.tsx`, `pages/guides/TopicSheet.tsx`: appear and disappear at once
- `components/layout/CatButton.tsx`: a plain slide

## Expected

- A dialog, confirm dialog, dropdown menu, full-screen sheet, photo viewer and the cat grow out of what was
  pressed, with the soft outline, and return into it, whatever closed them. No trigger any more: they shrink.
- A menu item or a dialog that opens another dialog flows into it. Toasts come out of the screen's edge and
  return into it, the others move up.
- Usable at once: focus, Esc, click outside and typing as before. Shorter than the page switch. Phones: no
  goo and no swing. Reduced motion: instant.
- Native popups (`<select>`, `<input type="date">`) are drawn by the browser and can't be animated.

## Plan

1. ui: `WINDOW_MORPH_MS`, `POPOVER_MORPH_MS` in `lib/morph.ts`; `lib/cardMorph.ts` with a duration, a host and
   several moves at a time.
2. ui: `lib/windowMorph.ts` (what was pressed, the queue after a commit) + `components/ui/WindowMorph.tsx`.
3. ui: `Modal`, `Dropdown`, `Tooltip`, `PhotoViewer`, `TopicSheet`, `CatButton`, `ToastContext` use it.

## Tests first

- `client/src/components/ui/WindowMorph.test.tsx`: dialog out of its button and back, focus; nested dialog;
  menu, Esc, fast clicks; menu item → dialog; toasts; photo viewer; cat; phone; reduced motion

## Files likely touched

- the above, `client/src/styles/index.css`, `client/src/pages/rooms/RoomMorph.tsx`

## Docs to update

Skill `ui`, `docs/structure.md`, `docs/behaviour.md`.

## Manual check

- Settings → Add room; Dispatcher → a task's ⋮ menu → choose room; a delete question; Language menu; a toast;
  a guide and its photo; Fomka's cat. Close with ×, Esc, a click outside. Desktop, phone, dark, reduced motion.
- Speed: `WINDOW_MORPH_MS`, `POPOVER_MORPH_MS` in `client/src/lib/morph.ts`.

## Resolution

- `WindowMorph` + `lib/windowMorph.ts` on the moves of `cardMorph.ts` (now with a pace and a host). Everything of one
  commit plays right after it; what was pressed last is the trigger, a closed menu hands its own on.
- `Modal`, `Dropdown`, `PhotoViewer`, `TopicSheet`, `CatButton` and the toasts use it, so all dialogs and questions have
  it. Tooltips spring out in CSS. 550 ms and 420 ms. The old CSS entrances are gone (also with reduced motion).
- The Cleaning dialog is still `RoomMorph`'s; its step to "Choose date" flows. `flow.ts` leaves a full-screen sheet alone.
- Native `<select>` and date popups can't be animated and the app draws none of its own.
- Tests: `WindowMorph.test.tsx` (8), `flow.test.ts` (1). Looked at frame by frame in headless Chromium, desktop, phone and
  dark, on a throwaway instance; not in Firefox or Safari. Found on the way: 190, 191.
