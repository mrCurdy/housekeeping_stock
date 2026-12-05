# 062 — Design system: replace the one-off colours and values with tokens

| Type   | Severity | Area | Size | Status | Depends on | Reported        |
| ------ | -------- | ---- | ---- | ------ | ---------- | --------------- |
| change | P2       | ui   | M    | fixed  | –          | user 2026-12-05 |

**Kickoff:** `Fix issue 062 (docs/issues/062-design-token-leaks.md) using the fix-issue skill.`

## Problem / request

> "fix all of them, except nessesary."

An audit of `client/src` found a few spots that skip the tokens in `styles/index.css`: raw black/white,
a computed avatar colour that ignores dark mode, and one-off `[…]` values. Replace each with a named token.

## Evidence → decision

- `components/ui/Avatar.tsx:5,35`: `text-white` + inline `oklch(0.6 0.15 hue)`. → keep the per-name hue, pass it
  as `--avatar-h` inline; add `--avatar-l`/`--avatar-c`/`--avatar-fg` (light + dark) and an `avatar-bg` `@utility`
  `background-color: oklch(var(--avatar-l) var(--avatar-c) var(--avatar-h))`; text `text-avatar-fg`.
- `components/ui/Button.tsx:15`: danger `text-white`. → new `--danger-fg` (light ≈ white, dark ≈ dark like `--primary-fg`, ≥ 4.5:1), `text-danger-fg`.
- `components/ui/Switch.tsx:33`: thumb `bg-white`. → new `--knob` (light white, dark ≈ oklch(0.95 …)), `bg-knob`.
- `components/layout/AppShell.tsx:175` `bg-black/40`, `components/ui/Modal.tsx:50` `backdrop:bg-black/50 backdrop-blur-[2px]`.
  → one `--scrim` colour (alpha inside the token, darker in dark mode) → `bg-scrim` / `backdrop:bg-scrim`; `--blur-scrim: 2px` in `@theme` → `backdrop-blur-scrim`.
- `context/ToastContext.tsx:63` `z-[100]`. → layer scale written as a comment in `index.css` next to the tokens:
  `z-10` sticky cells · `z-40` drawer / cheer layer · `z-50` popovers, flights, fireworks · `z-60` toasts; use `z-60`.
- `pages/stock/ItemsCard.tsx:156` `text-[0.6875rem]`. → `--text-2xs: 0.6875rem` in `@theme`, `text-2xs`.
- `pages/Login.tsx:99` `tracking-[0.5em]`, `pages/settings/PinForm.tsx:48` + `pages/team/Profiles.tsx:57` `tracking-[0.3em]`.
  → one `--tracking-pin: 0.3em` in `@theme`, `tracking-pin` in all three.
- `pages/stock/OverviewCard.tsx:115` `shadow-[1px_0_0_var(--border)]`. → `--shadow-pinned: 1px 0 0 var(--border)` in the `@theme inline` block, `shadow-pinned`.
- `components/ui/Spinner.tsx:8` `border-[3px]` → `border-3`. `pages/checklist/TaskList.tsx:201` `pl-[4.5rem]` → `pl-18` (follows density).
- `pages/Rooms.tsx:109`, `pages/Cleaning.tsx:97` `min-[420px]:` → `--breakpoint-xs: 420px` in `@theme`, `xs:`.

**Stay as they are (necessary):** QR `bg-white` (`QrCard.tsx:112`, scanners need a white quiet zone); the fireworks hex
`SALUTE_PALETTES` (canvas); `Slider` gradient `var(--…)` (computed %); runtime inline sizes/positions/durations;
`grid-cols-[minmax…]`, `w/max-w-[calc…]`, `h-[calc(100dvh…)]`, `min-h-[28rem]` layouts; `transition-[…]` lists; `ScoreStrip` `scale-[1.3]`/`shadow-[…]` (animation states).

## Expected

- Same look in light mode; dark mode now gets a fitting avatar, danger text and switch thumb.
- No `bg-black`, `text-white`, `z-[`, `text-[`, `tracking-[`, `border-[`, `min-[` left in `client/src` (except the listed exceptions).

## Plan

1. `ui`: tokens in `styles/index.css` (Layer 2 light + dark, `@theme inline` colour mappings, `@theme` for text/tracking/blur/breakpoint/shadow), z-scale comment.
2. `ui`: swap the classes in the files above.
3. Docs: the "semantic tokens only" line of `.claude/skills/ui/SKILL.md` names the new tokens and the z scale.

## Tests first

- `client/src/designTokens.test.ts` (new, reads the `client/src` `.tsx`/`.ts` files with `fs`): "no raw black/white colours outside QrCard",
  "no one-off z-index, text size, tracking, border width or breakpoint values".
- `client/src/components/ui/ui.test.tsx`: "Avatar takes its colour from the avatar tokens" (`avatar-bg`, `--avatar-h` set, no inline `oklch`),
  "danger Button uses text-danger-fg".

## Files likely touched

`styles/index.css`, `components/ui/{Avatar,Button,Switch,Modal,Spinner}.tsx`, `components/layout/AppShell.tsx`, `context/ToastContext.tsx`,
`pages/{Login,Rooms,Cleaning}.tsx`, `pages/settings/PinForm.tsx`, `pages/team/Profiles.tsx`, `pages/stock/{ItemsCard,OverviewCard}.tsx`,
`pages/checklist/TaskList.tsx`, tests, `.claude/skills/ui/SKILL.md`.

## Docs to update

skill `ui` (tokens line).

## Manual check

Light and dark: Team → Profiles avatars, a red Delete button, a Switch, open a dialog and the phone menu (dimmed + blur), a toast above
a dialog, Login PIN spacing, Rooms/Cleaning grid at ~430 px width, Stock overview pinned column line.

## Resolution

Added tokens (`--danger-fg`, `--knob`, `--scrim`, `--avatar-l/c/fg` + `avatar-bg` utility, `--text-2xs`, `--tracking-pin`, `--blur-scrim`, `--breakpoint-xs`, `--shadow-pinned`) in `styles/index.css`, with the z-scale comment, and swapped all listed one-offs.
Tests: `client/src/designTokens.test.ts` (new) and two cases in `ui.test.tsx`; seen failing first.
Also updated the `ui` skill tokens line. Kept QrCard `bg-white` and the listed exceptions.
