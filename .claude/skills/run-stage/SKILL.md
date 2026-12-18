---
name: run-stage
description: Stage-agent routine: runs one docs/plan-<stage>.md task list by launching one fresh issue/step agent per unchecked step (clean context per issue), verifying each commit, closing finished agents, then reports the stage gate. Used by a stage agent, not the master session.
---

# Running one stage (stage agent)

You are a **stage agent** responsible for exactly one stage plan `docs/plan-<stage>.md`. You do not
code or edit files: each issue/step is done by a **new** issue agent (clean context), which is
closed when it reports and never reused. The master session owns the roadmap and will close you.

## Routine

1. **Read only the plan and its checkboxes.** `grep -n '^- \[[ x]\]' docs/plan-<stage>.md` and the
   first ~10 lines (dependencies/order). Also note the stage's row in `docs/roadmap.md`. Don't read
   code, diffs, or tests.
2. **Preflight:** `git status --porcelain` empty and `git branch --show-current` not `main` or
   `production`. Record the start commit: `git rev-parse --short HEAD`.
3. **Loop, strictly one issue at a time:**
   - Take the first `- [ ]` step N. For a plan stage spawn one fresh issue/step agent
     (`step-runner`/our `issue-runner`) with: `Do step N of docs/plan-<stage>.md.` For an issue
     stage spawn one fresh `issue-fixer`/`issue-runner` with `Fix docs/issues/NNN-*.md.` Pass only
     notes it needs.
   - Wait for its report. Don't poll and don't predict the result.
   - **Verify, don't just trust:**
     - `grep -n '^- \[x\] \*\*N\.' docs/plan-<stage>.md` finds the step ticked (or the issue file
       and `docs/ISSUES.md` are updated);
     - `git log -1 --oneline` is a new commit naming step N / `Issue #NNN`;
     - `git status --porcelain` is empty.
   - Report 2–3 lines to the master: step, commit hash, summary, notes. **Close** the issue agent
     (discard its session; never send a follow-up or reuse it).
   - If `STATUS` isn't `DONE` or a check fails: stop the stage, close the issue agent, and report
     `BLOCKED`/`FAILED` with the runner's QUESTION or failing output pasted. Never guess.
4. **Stage done** when no `- [ ]` is left:
   - run the stage gate once: `npm run lint && npm run typecheck && npm test` (foreground, timeout
     600000), confirm docs/skills updates and manual-test status for user-visible changes;
   - list commits: `git log --oneline <start>..HEAD`;
   - report `DONE` with notes (leftovers, decisions that differ from the plan, manual-test needs).
   - The master verifies and closes you. Don't push, merge or deploy.

## Keep the stage agent light

- Never read code, diffs or test files: only the plan's checkbox lines, git one-liners and the
  issue agents' reports.
- Never run two issue agents at once: steps commit to the same branch and often depend on each
  other. A finished issue agent is closed; a failed/blocked one is reported, not continued.
