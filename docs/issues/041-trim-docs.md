# 041 — Trim docs/behaviour.md and docs/structure.md so agents read less

| Type  | Severity | Area | Size | Status | Depends on | Reported        |
| ----- | -------- | ---- | ---- | ------ | ---------- | --------------- |
| chore | P2       | docs | M    | fixed  | 040        | user 2026-12-02 |

**Kickoff:** `Fix issue 041 (docs/issues/041-trim-docs.md) using the fix-issue skill.`

## Problem / request

The user: "something is taking too many tokens, adjust so development is cheaper" → "yes, trim the docs after 040".
`docs/behaviour.md` (~40 KB) and `docs/structure.md` (~36 KB) are read by every fixer; many lines are one huge paragraph, so even a
`sed` of one section is thousands of tokens. Issue numbers, history ("since issue 020", "replacing 023's…") and test-level detail pile up.

## Expected

- **Same facts, fewer words**, target ≤ 50 % of today's size each, no rule lost:
  - one fact per bullet, short bullets (≤ ~200 chars), nested bullets instead of paragraph lines;
  - drop history and issue references ("(issue 026)", "since 020", "replacing …"): git and `docs/issues/` keep them;
  - drop what the code says plainly (exact class names, prop lists, timings already in `motionTiming.ts` → name the file instead);
  - keep: data model, rules (stored vs derived, permissions, limits), page behaviour a user would notice, known weak spots, routes table,
    file map, "Where to change X".
- Each `##`/`###` section starts with a one-line summary so `grep -n '^##'` + one `sed` finds the right part.
- `structure.md`: file map as a compact table/list (path — one line); no duplicate of what `ui` skill "Page files" lists (keep it in one place and
  link the other).
- No code changes. CLAUDE.md "Where to look" stays valid (adjust one line only if a section name changes).

## Tests first

None (docs). Check: `wc -c` before/after in the Resolution; `npm run lint` (Prettier on md) passes; grep that every route in `server/src/routes/*.ts`
still appears in `structure.md`.

## Files likely touched

`docs/behaviour.md`, `docs/structure.md`, maybe `.claude/skills/ui/SKILL.md` (Page files de-dup)

## Manual check

None for the app. The user may skim both files.

## Resolution

Rewrote both files as short nested bullets, history and issue references dropped, facts kept.
`behaviour.md` 43782 -> 30868 bytes (-29 %), `structure.md` 36927 -> 22373 (-39 %): the 50 % target was not reached, because few
rules were droppable without losing facts. Every `server/src/routes/*.ts` base path is still in `structure.md`.
`structure.md` page folders now list names only (file details stay in the `ui` skill "Page files"). `npm run lint` passes.
