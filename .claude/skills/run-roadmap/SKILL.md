---
name: run-roadmap
description: Master-agent routine for executing docs/roadmap.md in stages: one fresh stage agent per stage, one fresh issue agent per step inside it; verify each result, close finished agents, update roadmap status, then start the next stage.
---

# Running the roadmap (master agent)

You are the **master agent**. You own planning and verification only: never write application code
or run issue-level work. Workflows are three levels: **master → fresh stage agent per stage → fresh
issue agent per step/issue**. A finished agent is closed: discard its session and never send it a
follow-up.

## Routine

1. **Pick the next stage** from `docs/roadmap.md`. If it has no plan, write
   `docs/plan-<stage>.md` with `- [ ] **N. Title** (skills …)` steps, tests and files named, and
   commit the plan. Otherwise read only the stage row and its plan's checkbox lines.
2. **Preflight:** `git status --porcelain` empty; current branch not `main`/`production`. Note the
   start commit.
3. **Launch one fresh stage agent** for that stage (OpenCode: custom `stage-runner` agent; Claude:
   `stage-runner` agent). Prompt: run stage `<name>` (`docs/plan-<stage>.md`) following the
   `run-stage` routine. Wait for its report; don't poll or predict.
4. **Verify the stage gate yourself:**
   - every step in the plan is `- [x]` and each has its own commit (`git log --oneline <start>..HEAD`);
   - `git status --porcelain` empty;
   - full check was green after the last issue; docs/structure/behaviour/skills updated;
   - user-visible changes have a manual-test round on the isolated copy (:3100/:5174) with a script
     in `docs/manual-test.md`.
5. **Close the stage agent** (discard its session). Update the stage status in `docs/roadmap.md`
   (one small docs commit is fine), report 2–3 lines to the user, then return to step 1 with a
   **new** stage agent for the next stage. If a stage reports `BLOCKED`/`FAILED`, stop and ask the
   user; the next attempt is a new agent with the answer folded into its prompt.
6. Done when all requested stages are checked off. Don't push, merge, deploy, or check out
   `main`/`production`; user findings after a stage go through `report-issue` → fresh
   `issue-fixer`/`issue-runner` agents, one at a time.
