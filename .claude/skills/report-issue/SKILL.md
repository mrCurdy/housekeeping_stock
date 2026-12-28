---
name: report-issue
description: The default workflow whenever the user describes a new bug, feature, change or several of them (text or screenshot). Plan each one, log it in docs/ISSUES.md + docs/issues/NNN-*.md, then dispatch one fresh issue-fixer agent per issue (test first, one commit, agent stopped when done), one after another, and finish with a manual test session for the user. Also the dispatch pattern for any batch of already-logged open issues ("fix the open issues", "fix 004–006").
---

# Report → plan → issue → one fresh agent per issue → manual test

The main session is the **dispatcher**. It plans and logs issues and starts fixers. It never
fixes code itself, so its context stays small and every fix starts cold.

## 0. Preflight

- `git status --porcelain` clean (or only tracker files) and `git branch --show-current` is not
  `main` or `production`. Otherwise stop and ask.
- Note the start commit: `git rev-parse --short HEAD`.

## 1. Plan each issue (dispatcher)

- **Split by root cause**, one issue per root cause, sized to one agent session (~30 tool calls).
  A request bigger than ~3 issues or spanning a new area becomes a `docs/plan-<topic>.md` for the
  `run-stage` skill, or a numbered issue series when the user asks for an issue list.
- **Dedupe** against `docs/ISSUES.md` (both tables) and the open `docs/plan-*.md` steps.
- **Research only enough to plan:** the "Where to change X" table in `docs/structure.md`, the one
  section of `docs/behaviour.md` the issue touches, the area skill, and a `grep -n` for `file:line`
  evidence. No broad exploration and no agents for planning.
- **Questions only the user can answer** (behaviour choices, wording, who may do it): collect them
  all, ask once with AskUserQuestion, then plan. Don't ask what the code or the CLAUDE.md rules
  already decide.
- Next ID = highest ID in `docs/ISSUES.md` + 1, never below the floor its intro names (fixed issues get cleared). Copy `docs/issues/_TEMPLATE.md` to
  `docs/issues/NNN-short-slug.md` and fill every section. The plan follows the CLAUDE.md layer
  order; "Tests first" names the exact failing tests; "Manual check" says what the user will try.
- **Keep issue files short (~40 lines):** the user's words in one quote, the decisions, `file:line`
  evidence, Expected as bullets, the exact tests. No essays, no restating rules CLAUDE.md or the area
  skill already give the fixer. A design the fixer can work out from the code stays out.
- **Batch small findings:** several small changes in the same file/area from one manual-test round
  (wording, spacing, a colour, a radius) go in one issue, not one each. Split only by root cause or
  when they touch different layers.
- Add a row to the Open table. If a fixer is running, write the issue file now but add its row only
  after that fixer finishes (fixers edit `ISSUES.md`); tell the user it's queued.
- Show the user the logged issues in one line each (ID, title, size, order). Then dispatch without
  waiting, unless the user asked to review the plan first.
- Don't commit the tracker separately: the first fixer's commit includes it.

## 2. Fix, strictly one issue at a time

Order: dependencies first, then P0 → P1 → P2. For each issue spawn a **new** agent:

```
Agent(subagent_type: "issue-fixer", description: "Fix issue NNN",
      prompt: "Fix issue NNN (docs/issues/NNN-slug.md).")
```

- Add one line from an earlier fixer's NOTES only if it matters for this issue.
- **Model:** the `issue-fixer` runs on Sonnet by default (agent frontmatter). Pass `model: "opus"`
  only when an issue both adds a migration and crosses three layers, or needs tricky UI logic (drag and
  drop, animations, optimistic state). Size S and plain M issues stay on Sonnet.
- A user correction to the issue a fixer is working on goes to that fixer with SendMessage, plus
  a `Decision:` line in the issue file. That's the one case where a running fixer is messaged.
- Keep the prompt to the issue path plus at most 3 lines of notes (previous fixer's facts that matter,
  "don't touch the manual-test session", "include the tracker files"). No re-explaining the issue.
- A new Agent call is a clean context. Never reuse a fixer with SendMessage for the next issue,
  never fork, never run two fixers at once (they commit to the same branch).
- Wait for the completion notification; don't poll and don't predict its result.

**Close the fixer** as soon as its report arrives: `TaskStop` the agent (load it with
`ToolSearch("select:TaskStop")` once), even if it says it is waiting on something. Then
`ps -eo pid,args | grep -E 'vitest|tsx watch|vite' | grep -v grep` and kill only leftovers in this
repo that aren't the user's own `npm run dev` or the manual-test session.

**Verify, don't just trust the report:**

- `git log -1 --oneline` is a new commit `Issue #NNN: …`;
- the row is in the Closed table with `fixed`; `git status --porcelain` is empty.

**Review:** if the commit touches `server/`, `shared/`, auth, storage or the data flow
(`StockContext`, `lib/api.ts`), spawn a fresh `reviewer`: `Review commit <hash> for
docs/issues/NNN-slug.md.` On `CHANGES` follow the review round in the `run-hardening` skill. Skip it
for pure styling or text.

Tell the user 2–3 lines per issue: commit, what changed, new issues the fixer logged.

If `STATUS` isn't `DONE` or a check fails: **stop the batch**, show the QUESTION or failing output,
wait for the user. On their answer, write it into the issue file ("Decision: …") and spawn a new
fixer for it.

If a fixer finished the work (tests green, tracker updated) but didn't commit, run
`npm run lint && npm run typecheck && npm test` yourself, commit its diff as `Issue #NNN: <title>`,
and tell the user.

## 3. Manual test session (after the last fixer)

When every issue of the batch is `fixed`, use the `manual-test` skill: write the test script rows
from each issue's "Manual check" and the fixers' notes, start the isolated session, and give the
user the URL, PINs and the script. When the user reports findings, start again at step 1.

Don't push, merge or deploy unless the user asks. List the batch: `git log --oneline <start>..HEAD`.
