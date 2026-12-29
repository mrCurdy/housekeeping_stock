# Roadmap

Working plan after the 2026-12-18 audit (`docs/audit.md`). This file is the entry point for
planning; each stage has (or gets) a task list in `docs/plan-<stage>.md`. Its steps are the only
work items to execute, one fresh agent per step or issue, low context per session.

## Roles: master → stage agent → issue agent

In Claude Code there is no separate stage agent: the main session does that level itself with the
`run-stage` skill (manage only) and starts the `step-runner` / `issue-fixer` agents.

The workflow is a strict three-level hierarchy. **One agent owns one scope; a finished agent is
closed and never resumed.** Use a new session for every stage and every issue.

| Level            | Scope                                | Does                                                                                                                                                                      | Never does                                                              |
| ---------------- | ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| **Master** (you) | The whole roadmap                    | Picks the next stage, creates/updates the stage plan, launches one fresh **stage agent**, verifies its stage gate, updates this roadmap, closes it, starts the next stage | Writes application code or runs issue-level work                        |
| **Stage agent**  | Exactly one `docs/plan-<stage>.md`   | Launches one fresh **issue agent** per unchecked step/issue, verifies checkbox + commit + clean tree after each, reports the stage summary, closes                        | Edits code itself; runs two issue agents at once; reuses an issue agent |
| **Issue agent**  | Exactly one step or one logged issue | Writes tests first, implements, full check green, updates docs/skills, ticks the checkbox, one commit, reports, stops                                                     | Starts another step/issue; spawns agents; pushes/deploys                |

A finished agent is **closed**: discard its session id, never send it a follow-up, and never ask it
to do a second issue or stage. If it reports `BLOCKED`/`FAILED`, stop the stage and report to the
user; the next attempt is a new agent with the answer folded into the prompt.

### Master routine

1. **Pick the next stage** from the table below. For a stage without a plan, create
   `docs/plan-<stage>.md` first: issue-sized steps (`- [ ] **N. Title** (skills …)`), tests and files
   named, then commit the plan. The master does not code.
2. **Preflight:** `git status --porcelain` empty, branch not `main`/`production`; note the start
   commit. Launch **one fresh stage agent** for the plan (`Stage: docs/plan-<stage>.md`), using
   `.opencode/agents/stage-runner.md`.
3. **Wait for the stage report** (don't poll). Verify the stage gate yourself:
   - every step is `- [x]` and has its own commit;
   - `git status --porcelain` is empty;
   - the last full check was green; user-visible changes have a manual-test round.
4. **Close the stage agent.** Update its status in this roadmap (one small docs commit is fine), then
   go to step 1 for the next stage with a **new** stage agent. Never continue the old one.

### Stage agent routine

1. Read only the plan's first ~10 lines, its checkbox lines, and its stage row here.
2. Take the first unchecked step. Launch **one fresh issue agent** for only that step (plan-step
   routine) or, for a logged issue, the `issue-fixer` routine. One at a time.
3. Wait for the issue report. Verify `- [x]` for that step, `git log -1 --oneline` names it, and
   `git status --porcelain` is empty. Report 2–3 lines to the master. **Close the issue agent**
   (never reuse it), then launch a fresh one for the next step.
4. On `BLOCKED`/`FAILED` or a failed check: stop, close the issue agent, and report the stage as
   `BLOCKED`/`FAILED` with the exact question or failing output. Do not guess.
5. When no unchecked step remains, run the stage gate once (full check + docs + manual-test note),
   list the stage's commits and notes, and report `DONE`. The master closes you.

### Stage gate (after every issue, and again at stage end)

- `npm run lint && npm run typecheck && npm test` green (full suite, foreground);
- changed behaviour/files have `docs/structure.md` / `docs/behaviour.md` / matching skill updated in
  the same commit (new env vars also in `config.ts`, `.env.example`, `docker-compose.yml`,
  `README.md`);
- user-visible changes get a `manual-test` session on the isolated copy (:3100/:5174) with a script
  in `docs/manual-test.md`; user findings become new issues via `report-issue`.

Fresh-agent cost stays low because each issue agent reads only its plan step/issue, the named files,
and the named skill — not this roadmap, the audit, the whole codebase, or `i18n/et.ts`/`ru.ts`.

## Stages

| Stage | Goal                                                                                                                                                | Task list                                                                          | Status                                                           | Gate / infra update                                                                                            |
| ----- | --------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- | ---------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| 1     | **Foundation**: faster server tests, stable client harness, smaller mutation/drag modules                                                           | [`docs/plan-infra.md`](plan-infra.md)                                              | done                                                             | full check green; client test helpers documented in `docs/structure.md`; no behaviour change                   |
| 2     | **Guides**: photo albums/topics linked from tasks, read marks, print                                                                                | [`docs/plan-guides.md`](plan-guides.md) (10 steps)                                 | in progress (prereqs #064–#066 closed)                           | full check green after each step; migration ≥ next free number; manual phone check + print/PDF                 |
| 3     | **Runtime hardening**: one client "today" source, conditional `/data` polling/backoff, instruction alignment, optional `api.test.ts` split          | create `docs/plan-runtime.md` at stage start (issues via `report-issue` if needed) | planned                                                          | full check green; tests for date rollover and 304 polling; `AGENTS.md`/skills aligned; poll bandwidth measured |
| 4     | **Features**: #015 live progress on Team board, then user-reported/backlog issues                                                                   | log/plan issues via `report-issue`; add `docs/plan-*.md` for multi-step features   | backlog                                                          | per-issue full check + manual test; #015 depends on closed 008/010/011                                         |
| 5     | **Polish / scale (as needed)**: `ETag`-driven poll backoff, split `api.test.ts` for parallel runs, typed route body helper, schema/rows file splits | create plan when started                                                           | idea                                                             | only if profiling/feedback justifies; keep no-new-framework rule                                               |
| 6     | **Brick Game**: a handheld brick game in the menu for every login (client only, no new library)                                                     | [`docs/plan-brickgame.md`](plan-brickgame.md) (16 steps)                           | planned: starts after the current stage is finished and released | full check green after each step; manual phone check (portrait, landscape); no "Tetris" name in the UI         |

## Stage notes

- **Stage 1** touches no product behaviour: server tests get cheap scrypt parameters (with
  backward-compatible stored hashes), `Settings.test.tsx`'s flaky Excel test moves onto a shared
  render/stub/API helper, `mutations.ts` splits into area modules behind its existing barrel, and
  the two pointer-drag hooks share pure geometry/edge-scroll helpers. Run `run-stage` on
  `docs/plan-infra.md` once `git status` is clean and on a working branch (not `main`/`production`).
- **Stage 2** is the existing Guides plan. Start when Stage 1 is done (or independently if the user
  prefers); take the next free migration number at the time of the step and never edit applied
  migrations. Its "Later" section lists follow-ups not in the plan.
- **Stage 3** candidates come from audit weaknesses #1 (remaining speed), #6 (today/timezone), #7
  (instruction split), #8 (polling) and #10 (test isolation). Write the plan before dispatching
  agents; each item must be test-first and one commit.
- **Stage 4** #015 is already in `docs/ISSUES.md` under "Roadmap (next stage)". Before dispatch,
  create its issue file from `docs/issues/_TEMPLATE.md` (permissions for live team board, polling
  vs push, data shape) and let a fresh `issue-fixer` implement it.
- Keep `docs/audit.md` as a snapshot; update this roadmap (not the audit) as stages complete.
