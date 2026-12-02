# 043 — Trim the Team parts of docs/behaviour.md (remove overlap)

| Type  | Severity | Area | Size | Status | Depends on | Reported        |
| ----- | -------- | ---- | ---- | ------ | ---------- | --------------- |
| chore | P2       | docs | S    | fixed  | 042        | user 2026-12-02 |

**Kickoff:** `Fix issue 043 (docs/issues/043-trim-team-docs.md) using the fix-issue skill.`

## Problem / request

The user: "yes, trim the Team section too" (after 041, which cut `behaviour.md` 43.8 → 30.9 KB). 041 noted the `## Team` section and the
`/team` and `/my-day` page texts under `## Pages` overlap.

## Expected

- Each fact once: rules and data (points, levels, plan, cleaning task, done/undo, permissions) in `## Team`; what the screens do in the
  `/team` / `/my-day` page entries, linking back ("see Team → Daily plan") instead of restating.
- Animation details: one line naming `pages/myday/motionTiming.ts` and the effects, not durations/scales.
- Target: the Team-related text at least 30 % shorter; no rule lost; section names unchanged (CLAUDE.md stays valid).

## Tests first

None (docs). Resolution: `wc -c docs/behaviour.md` before/after; `npm run lint` passes.

## Files likely touched

`docs/behaviour.md` only.

## Resolution

`behaviour.md` 30868 → 26765 B; Team-related text (`/my-day`, `/team`, `## Team`) 15095 → 10523 B (-30 %). Rules once in `## Team` (new "Identical copies" bullet); page entries keep screens and link back; animation detail is one line naming `motionTiming.ts`. Section names unchanged.
Added five weak spots (future day plan, built-in title language, cleaning tick without room, failed save loses typing, whole /data polled). Docs only; lint passes.
