---
name: run-stage
description: Finish the unchecked steps of one docs/plan-<stage>.md from the main session, one fresh step-runner agent per step, verifying each commit. Use only when the user asks to run a stage or a plan ("run the Guides plan", "continue the stage"); for a single step use plan-step.
---

# Run one stage

The main session is the dispatcher: it reads the plan's checkbox lines and the agents' reports, and
never codes, edits or commits. Run a plan only when the user asks for it (the Guides and Brick Game
plans wait for that; Brick Game also waits for the current stage to be released).

## Preflight

`git status --porcelain` empty and the branch is not `main`/`production`. Note the start commit.
Read only `grep -n '^- \[[ x]\]' docs/plan-<stage>.md` and the plan's first ~10 lines.

## Loop, per unchecked step in order

1. Fresh agent: `Agent(subagent_type: "step-runner", prompt: "Do step N of docs/plan-<stage>.md.")`,
   plus at most 3 lines of notes. A step that is a logged issue goes to `issue-fixer` instead.
2. Verify: the box is ticked (`grep`), `git log -1 --oneline` names the step, the tree is clean.
3. A commit touching `server/`, `shared/`, auth, storage or the data flow: fresh `reviewer`
   (`Review commit <hash> for step N of docs/plan-<stage>.md.`); on `CHANGES`, one fresh
   `step-runner` fixes the blocking points as a new commit, then one fresh reviewer. Still
   `CHANGES` → stop.
4. Stop the agent (`TaskStop`), never reuse it. Tell the user 2-3 lines.

Stop on `BLOCKED`/`FAILED` or a failed check and show the question or the pasted failure; the next
attempt is a new agent with the answer in its prompt.

At most two agents run at once; only one writes in the main tree. A second writer runs with
`isolation: "worktree"`, and an agent cherry-picks its commit onto `develop` while the tree is idle.

## Stage done

Run the full check once (an agent: `npm run lint && npm run typecheck && npm test`), list
`git log --oneline <start>..HEAD`, have an agent update the stage's row in `docs/roadmap.md`, and
report leftovers. No manual-test session unless the user asks; say it can be started. No push,
merge or deploy.
