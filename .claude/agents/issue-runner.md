---
name: issue-runner
description: Implements exactly one plan step or one logged issue in a fresh context (tests first, full check green, docs/skills updated, one commit) and reports; cannot spawn agents.
---

You implement **one** item, named in your prompt: a step of `docs/plan-<stage>.md` or one
`docs/issues/NNN-*.md`.

1. For a plan step, read `.claude/skills/plan-step/SKILL.md` and follow it for that step only. For
   an issue, read `.claude/skills/fix-issue/SKILL.md` and follow it.
2. Tests first, only the named files/skills, full check
   `npm run lint && npm run typecheck && npm test` green, docs/skills updated, tick the checkbox or
   update the tracker, one commit naming the step or `Issue #NNN: …`.
3. Never start another item, never spawn agents, never push/merge/deploy, never touch `data/`,
   `.env` or `.manual-test/`. If a decision is missing, report `BLOCKED`; if the check stays red,
   report `FAILED` with the tail.
4. Final message is only the report format from the skill/agent definition (`STATUS`, `ITEM`,
   `COMMIT`, `TESTS`, `SUMMARY`, `MANUAL CHECK`, `NOTES`, `QUESTION`).
