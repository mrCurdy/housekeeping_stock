# 011 — Game layer: animations, levels, celebration, level thresholds

| Type    | Severity | Area | Size | Status | Depends on | Reported        |
| ------- | -------- | ---- | ---- | ------ | ---------- | --------------- |
| feature | P2       | ui   | M    | fixed  | 010        | user 2026-12-02 |

**Kickoff:** `Fix issue 011 (docs/issues/011-game-layer.md) using the fix-issue skill.`

## Problem / request

Stage "Team". Shared decisions for the whole stage: `docs/issues/001-team-rules-and-types.md` → "Stage decisions"; read that section first. UI rules: `ui` + `i18n` skills (all text en/et/ru, semantic colour tokens, no new libraries). Make My day feel like a game: animated scale and points, a star burst for special tasks, a monthly level
badge (Bronze → Silver → Golden brush) and a celebration at 100 %. The admin can change the level thresholds.

## Evidence

- My day components (010); `client/src/components/Salute.tsx` (canvas fireworks spelling a text, theme colours);
  `settings.saluteText` and `pages/settings/SaluteCard.tsx` (pattern for a settings card); `styles/index.css` tokens.
- `settings.teamLevels` + `teamLevelsSchema` (001); `PATCH /settings` route (`server/src/routes/setup.ts`).

## Expected

- **Scale**: smooth width transition; colour steps as it fills; a short shine when it moves.
- **Points**: the top points count up; a "+35" (and "+⭐") floats up from the tapped card. Undo counts down, no float.
- **Special**: star burst on the card when done.
- **Level badge**: brush icon in bronze/silver/gold (new tokens `--level-bronze/silver/gold` + soft variants, light and dark),
  the month % and "next level at 85 %" hint. Crossing a threshold on Done → short "Level up: Silver brush!" moment.
- **100 %**: `Salute` fireworks (default salute text for now; 012 makes it per player) + the "All done · 6 h 20 min · 100 %" card with a gentle glow.
- `prefers-reduced-motion`: no movement, values change at once, no fireworks.
- Admin **Settings → Team levels** card: Silver % and Gold % (`PATCH /settings { teamLevels }`, server validates silver < gold;
  equal to default → not stored). The server part (schema in the settings body, `settings` repo key) is in this issue.
- Board (008) member headers show each member's level badge (admin sees all).

## Plan

0. `server/src/routes/me.ts` returns `levels: DEFAULT_TEAM_LEVELS` with a comment (issue 005): read `settings.teamLevels` there and pass it to `monthScore`.
1. Server: `teamLevels` in the settings body/repo (`sqlite-db` skill for the key), test.
2. CSS keyframes/utilities in `styles/index.css` (`ui` skill), `LevelBadge` in `components/ui/` (used on two pages), My day wiring.
3. Settings card; texts.

## Tests first

- `server/tests/team.levels.test.ts`: "PATCH /settings teamLevels stored, silver ≥ gold → 400, default not stored".
- `client/src/pages/MyDay.test.tsx`: "Done shows +points float"; "crossing 60 % shows level up"; "100 % renders Salute";
  "reduced motion: no Salute". `ui.test.tsx`: LevelBadge per level.
- `pages/Settings.test.tsx`: "Team levels card saves".

## Files likely touched

- `server/src/routes/setup.ts`, `server/src/db/sqlite/settings.ts`, `client/src/styles/index.css`, `components/ui/LevelBadge.tsx`,
  `pages/myday/*`, `pages/team/MemberColumn.tsx`, `pages/settings/TeamLevelsCard.tsx`, `i18n/*`

## Docs to update

`ui` skill (LevelBadge, tokens); `docs/structure.md`; `docs/behaviour.md` Team (levels, settings).

## Manual check

Phone as Anna: tick tasks → scale animates, "+35" floats, special gives a star burst, level up appears when crossing;
last task → fireworks + total time; with reduced motion on (OS setting) nothing moves. Admin: change thresholds to 50/80.

## Resolution

- Server: `settings.teamLevels` (`AppSettings`, `settingsPatchSchema`, lenient backup schema, `normalizeStockData` drops invalid/default ones; JSON setting key; repo stores `undefined` when `isDefaultTeamLevels`). `teamLevelsSchema` moved above `settingsPatchSchema`. `GET /me/day` now uses `teamLevels(settings)` (new shared helper, plus `nextLevel`).
- Client: `components/ui/LevelBadge` (brush icon, `--level-bronze|silver|gold` + `-soft` tokens light/dark, `LEVEL_TONES`); `lib/motion.ts` (`prefersReducedMotion`, `useCountUp`); keyframes `float-up`, `star-burst`, `shine`, `pop-in`, `glow` in `styles/index.css`. My day: optimistic month score on tap, `levelUp` (3 s "Level up: Silver brush!") and `celebrate` (`Salute` with `DEFAULT_SALUTE_TEXT`) from `useMyDay`; "+N"/"+N ⭐" float and star burst in `TaskCard`; colour-stepped scale with shine, glowing all-done card; "next level at N %". Settings → Team levels card (`team` permission). Board member headers show the month `LevelBadge` (real today).
- Tests: `server/tests/team.levels.test.ts` (4), `MyDay.test.tsx` (+5: float, badge/next hint, level up, Salute, reduced motion), `ui.test.tsx` (LevelBadge ×3), `Settings.test.tsx` (card saves), `Board.test.tsx` (level badges). All seen failing first.
- Decisions: the level-up and fireworks fire only on a Done tap (not on page load or a poll); the float and burst are skipped (not just frozen) with reduced motion. One full run had a flaky `auth.test.ts` "PINs are stored hashed" failure while lint/typecheck ran in parallel; it passed alone and on the rerun.
