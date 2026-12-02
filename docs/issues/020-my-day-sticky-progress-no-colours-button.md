# 020 — My day: progress bar sticks under the top bar; remove the "My colours" button

| Type   | Severity | Area | Size | Status | Depends on | Reported                      |
| ------ | -------- | ---- | ---- | ------ | ---------- | ----------------------------- |
| change | P1       | ui   | S    | fixed  | –          | user 2026-12-02 (manual test) |

**Kickoff:** `Fix issue 020 (docs/issues/020-my-day-sticky-progress-no-colours-button.md) using the fix-issue skill.`

## Problem / request

Manual test, screenshot: phone ~390 px, dark theme, sunset palette, English, Maria logged in on `/my-day`. Top to bottom:
app top bar (☰ Fomka · language EN · palette · theme · logout), greeting "Good afternoon, Maria", date, an outlined
**"My colours"** button, the score card (340 points · ⭐ 2 · Bronze brush · "This month: 47 % · next level at 60 %"),
then the progress bar with "0 / 110 min · 0 %", then the task cards (Linen room order, Window wash ⭐, Room check-out cleaning…).

The user: "remove extra btn my colors, we have it on the top bar. Stick the progress bar on the top below the top bar".
The top bar's palette and theme toggles already save to the member's profile (issue 014), so the button duplicates them.
When the task list is scrolled, the progress bar disappears, but it's the thing the player wants to see move.

## Evidence

- `client/src/pages/MyDay.tsx:54-65` the `PageHeader` `actions` button (`tx.look.open`) and `<LookSheet>`; `:96` `<ProgressScale>` sits below `ScoreStrip`, inside the normal flow.
- `client/src/pages/myday/LookSheet.tsx` used only by `MyDay.tsx`.
- `client/src/components/layout/AppShell.tsx:148` the top bar (`h-14`, not sticky itself; the page content scrolls below it).
- `client/src/pages/MyDay.test.tsx` "My colours sheet picks forest".

## Expected

- No "My colours" button and no `LookSheet` on My day. Delete `LookSheet.tsx` and its now-unused texts (`myDay.look.*` in en/et/ru)
  if nothing else uses them; palette names used by the header toggle stay.
- The progress bar block (bar + "N / M min · P %", and the 100 % "All done" state) is the **first thing under the top bar** and
  **sticky** (`sticky top-0`, solid `bg-bg`/surface background, small bottom border or shadow, `z-` above the cards), so it stays
  visible while the cards scroll. Its animations (011) keep working. Order below it: greeting + date, score card, level-up message, cards.
- With no tasks today, no progress bar (empty state as now).
- Phone first: no sideways scroll; the sticky block doesn't cover the first card when scrolled to the top.

## Plan

1. `MyDay.tsx`: drop the button, state and `LookSheet`; move `ProgressScale` to the top in a sticky wrapper (check which
   element scrolls in `AppShell` so `top-0` lands right under the top bar).
2. Remove `LookSheet.tsx` + unused texts (`i18n` skill: grep before deleting keys).
3. Docs.

## Tests first

- `client/src/pages/MyDay.test.tsx`: replace "My colours sheet picks forest" with "no My colours button on My day";
  add "progress bar comes before the greeting and is sticky" (DOM order + the sticky class on its wrapper).
- `client/src/context/ThemeContext.test.tsx` keeps covering the header toggles saving to the profile.

## Files likely touched

- `client/src/pages/MyDay.tsx`, `client/src/pages/myday/LookSheet.tsx` (delete), `i18n/{en,et,ru}.ts`, `MyDay.test.tsx`

## Docs to update

`docs/behaviour.md` `/my-day` (layout, colours via the top bar only); `docs/structure.md` (LookSheet gone); `ui` skill "Page files".

## Manual check

Phone as Maria: no "My colours" button; the bar is right under the top bar and stays there while scrolling the cards;
tapping Done still animates it; the top-bar palette/theme toggles still change and keep Maria's colours.

## Resolution

`MyDay.tsx`: removed the "My colours" button, state and `LookSheet` (file deleted, `myDay.look.*` removed in en/et/ru). The `ProgressScale` now sits first in a sticky wrapper (`sticky top-0 z-10 -mt-6 border-b bg-bg`; `main` in AppShell is the scroller, `-mt-6` cancels its top padding), only when there are tasks. Docs (behaviour, structure, ui skill, manual-test M14) updated. Tests: "no My colours button on My day" and "progress bar comes before the greeting and is sticky" (both failed first); the old LookSheet test was removed.
