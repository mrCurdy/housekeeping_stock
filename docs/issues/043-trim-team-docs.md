# 043 — Trim the Team parts of docs/behaviour.md (remove overlap)

| Type  | Severity | Area | Size | Status | Depends on | Reported        |
| ----- | -------- | ---- | ---- | ------ | ---------- | --------------- |
| chore | P2       | docs | S    | open   | 042        | user 2026-12-02 |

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

_(filled by the fixer)_
