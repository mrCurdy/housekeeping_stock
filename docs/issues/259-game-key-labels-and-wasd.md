# 259 — Game device: keyboard labels on the keys, WASD for the D-pad

| Type    | Severity | Area      | Size | Status | Depends on | Reported        |
| ------- | -------- | --------- | ---- | ------ | ---------- | --------------- |
| feature | P2       | ui · i18n | M    | fixed  | 258        | user 2026-12-29 |

**Kickoff:** `Fix issue 259 (docs/issues/259-game-key-labels-and-wasd.md) using the fix-issue skill.`

## Problem / request

User: "write what keyboard keys are what btns. logically that arrows/wasd and a space". The D-pad
should also take W A S D, Rotate should be Space, and each key should show its key on the device.

## Evidence

- `client/src/pages/game/useGame.ts:20-33`: `KEYS` maps by `code`: arrows, `Space`/`KeyZ` rotate,
  `Enter`/`NumpadEnter`/`KeyP` start, `KeyM`, `KeyR`, `KeyO`. No `KeyW`/`KeyA`/`KeyS`/`KeyD`.
  A grep of `client/src` finds no other handler on those codes (games, pages, dialogs).
- `useGame.ts:112-121`: window `keydown`; a focused control keeps `Space`/`Enter`
  (`ACTIVATION`, `CONTROL`). Existing test `GameControls.test.tsx:120` "leaves a focused button its own Space and Enter" stays true.
- `client/src/pages/game/Keys.tsx`: D-pad arrows have only `aria-label`, no visible text; the
  centre cell of the 3×3 grid is empty; Rotate shows "Rotate" only; service keys show their names
  (`ServiceKeys`) but no key.
- `client/src/i18n/en.ts:895-905`: `game.*` names (`left`, `rotate`, `start`, …) in en; et/ru alike.
- `docs/behaviour.md:85`: the keyboard sentence (arrows, Space/Z, Enter/P, M, R, O).

## Expected

- D-pad: arrows and W/A/S/D move, on the same keys as now (W up, A left, S down, D right; by
  `code`, so by key position like the rest). Hold repeats as arrows do.
- Each key shows its key under its name, on fine-pointer devices only:
  - D-pad centre: "Arrows" and "WASD";
  - Rotate: "Space" (Z keeps working but is not shown);
  - Start/Pause: "Enter · P";
  - Sound "M", On/Off "O", Reset "R".
- Words are i18n: "Arrows" (en) / "Nooled" (et) / "Стрелки" (ru); "Space" / "Tühik" / "Пробел".
  Letters and "Enter" are the same in all three.
- Touch-only devices (coarse pointer) show no key text; the layout is the same as today.
- No change to key handling beyond the W/A/S/D codes; Space on a focused device key keeps its
  own press (the existing rule).

## Plan

1. `useGame.ts`: add `KeyW: 'up'`, `KeyA: 'left'`, `KeyS: 'down'`, `KeyD: 'right'` to `KEYS`; the
   repeat rule (`code.startsWith('Arrow')`) becomes "a move key" (arrows and WASD), with `once`
   still honoured.
2. `Keys.tsx`: add a `KeyHint` span (`hidden pointer-fine:block`, `text-fg-muted`, `text-device` or
   smaller) under each label; fill the D-pad centre cell. Keep the 15/17 cqmin sizes so the
   landscape and portrait grids still fit (check 320 × 568 and 568 × 320).
3. `en.ts`, `et.ts`, `ru.ts`: `game.keys.{arrows, wasd?, space, enter, ...}` as above (`t` from
   `useI18n()`; the `i18n` skill checks the three files match).
4. `docs/behaviour.md:85`: the keyboard sentence gets WASD and the visible key labels (fine pointer
   only). No new file, so `docs/structure.md` stays.

Skills: `ui`, `i18n`. CLAUDE.md: no raw colours, all text via `t`.

## Tests first

- `client/src/pages/GameControls.test.tsx`: "plays from the keyboard: W A S D move like the arrows" (new, next to line 79).
- `client/src/pages/game/Keys.test.tsx`: "shows the key under each key name, the Arrows/WASD centre, Space on Rotate" (new).
- `client/src/pages/Game.test.tsx`: "the key names are translated in en, et and ru" (new; or the existing `i18n.test.tsx` key-set test covers it).

## Files likely touched

- `client/src/pages/game/useGame.ts`
- `client/src/pages/game/Keys.tsx`
- `client/src/i18n/en.ts`, `client/src/i18n/et.ts`, `client/src/i18n/ru.ts`
- `client/src/pages/GameControls.test.tsx`, `client/src/pages/game/Keys.test.tsx`
- `docs/behaviour.md`

## Docs to update

`docs/behaviour.md` (Game paragraph, keyboard sentence) · skill `ui` only if the fixer finds a rule
it needs to correct · or "none" otherwise.

## Manual check

/game on desktop: every key shows its key; W A S D and arrows both move a game; Space rotates;
Start with Enter and P. Phone (touch): no key text, the device as before. Et and ru: the words
"Tühik"/"Nooled" and "Пробел"/"Стрелки" fit, nothing cut off in portrait and landscape.

## Resolution

W/A/S/D move and repeat like the arrows; a `KeyHint` under each key name and "Arrows"/"WASD" in the
D-pad centre, on fine pointers only, `aria-hidden` so the button names stay. New `game.keys` in en/et/ru.
Tests: GameControls (WASD), Keys (hints), Game (translations). Differs from the plan: the letters
"WASD", "M", "O", "R" and "·" are literal (same in every language); only the words are i18n.
