# 258 — Game device: raised body and round keys

| Type   | Severity | Area | Size | Status | Depends on | Reported        |
| ------ | -------- | ---- | ---- | ------ | ---------- | --------------- |
| change | P2       | ui   | S    | fixed  | –          | user 2026-12-29 |

**Kickoff:** `Fix issue 258 (docs/issues/258-device-raised-body-and-keys.md) using the fix-issue skill.`

## Problem / request

User (screenshot of /game, desktop): "add a bit of visual volume to the body case and btns".
The pale body and the black round keys look flat. Give them depth (raised look, a subtle top
highlight and bottom shade) in light and dark themes. Layout, sizes and keys stay as they are.

## Evidence

- `client/src/pages/game/Device.tsx:31`: the body is `bg-surface-2 border-border shadow-card`, one flat colour.
- `client/src/pages/game/Keys.tsx:13`: `CAP` (all round keys, D-pad and Rotate) is `bg-primary shadow-card`, no highlight or edge.
- `client/src/styles/index.css:313`: `--shadow-card` is the only shadow token; no device or key tokens exist.
- `client/src/styles/index.css:21-160`: `:root` and `[data-theme='dark']` hold the surface tokens; the new tokens go in both.

## Expected

- The body reads as a raised case: a slight top-to-bottom gradient on `--surface-2`, a light inner
  top edge and a deeper outer shadow; the LCD frame stays recessed (no change to it).
- Each round key looks domed: an inner top highlight, an inner bottom shade and a soft outer shadow.
  Pressed (`group-active`, `data-pressed`) the shadow shrinks with the existing `scale-95`.
- Light and dark both look right; no raw colours in components (only tokens in `index.css`).
- Colours of the LCD, labels and keys' fill are unchanged.

## Plan

1. `client/src/styles/index.css`: add tokens in `@theme` (`--shadow-device`, `--shadow-key`,
   `--shadow-key-pressed`, `--device-body` gradient) and their values in `:root` and
   `[data-theme='dark']`, using `--shadow-strength` like `--shadow-card`. Expose as Tailwind utilities.
2. `Device.tsx`: body uses `bg-device-body shadow-device`; `Keys.tsx`: `CAP` uses `shadow-key`,
   pressed states use `shadow-key-pressed`.
3. Check 320 × 568, 390 × 844 and 1366 × 600 in light and dark (the `ui` skill's phone rules apply).
   No layout or size change.

Skill: `ui` (styling). No i18n text. No server, shared or db change.

## Tests first

- `client/src/pages/Game.test.tsx`: "the body and every round key carry the raised classes" (the
  body has `shadow-device`, every key cap has `shadow-key`). Visual look is confirmed by hand.

## Files likely touched

- `client/src/styles/index.css`
- `client/src/pages/game/Device.tsx`
- `client/src/pages/game/Keys.tsx`
- `client/src/pages/Game.test.tsx`

## Docs to update

none (the device description in `docs/behaviour.md` says only "the rest follows the theme"; still true).

## Manual check

/game on desktop, light and dark, default palette: body and keys look raised; press a key, the cap
sinks; phone portrait and landscape: nothing cut off, no layout shift.

## Resolution

New tokens in `index.css` (light and dark): `bg-device-body`, `shadow-device`, `shadow-key`,
`shadow-key-pressed`; the case and all key caps use them. Test in `Game.test.tsx`.
Differs from the plan: per-theme light/shade/drop colour tokens instead of `--shadow-strength`
(the dark theme needs other alphas, and the strength also drives `shadow-card` app-wide).
Looks are not verified in a browser.
