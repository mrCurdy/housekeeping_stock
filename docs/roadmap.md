# Roadmap

Working plan after the 2026-12-18 audit (`docs/audit.md`). This file is the entry point for
planning; each stage has (or gets) a task list in `docs/plan-<stage>.md`. Its steps are the only
work items to execute, one fresh agent per step or issue, low context per session.

## How to run a stage

1. **Pick the next stage** from the table below. Read only `docs/audit.md` (relevant rows) and the
   stage plan. For a stage without a plan yet, create `docs/plan-<stage>.md` and break it into
   issue-sized steps (`- [ ] **N. Title** (skills …)`), each with tests and files named, then commit
   the plan.
2. **Run the task list** with the `run-stage` skill:
   - first unchecked step → spawn one fresh `step-runner` agent for only that step
     (`Step N of docs/plan-<stage>.md`);
   - the runner writes tests first, implements, runs
     `npm run lint && npm run typecheck && npm test` green, updates docs/skills, ticks the checkbox,
     makes one commit named for the step, and stops;
   - main session verifies checkbox + commit + clean `git status`, reports 2–3 lines, then dispatches
     the next fresh agent. Never run two agents at once.
   - For a logged bug/change, use `report-issue` to write `docs/issues/NNN-*.md` + `docs/ISSUES.md`,
     then one fresh `issue-fixer` agent per issue (`fix-issue`), one at a time, same gate and commit.
3. **Stage gate (after every step, and again after the stage):**
   - `npm run lint && npm run typecheck && npm test` is green (full suite, foreground);
   - changed behaviour/files have `docs/structure.md` / `docs/behaviour.md` / matching skill updated
     in the same commit (new env vars also in `config.ts`, `.env.example`, `docker-compose.yml`,
     `README.md`);
   - user-visible changes get a `manual-test` session on the isolated copy (:3100/:5174) with a
     script in `docs/manual-test.md`; user findings become new issues via `report-issue`.
4. **Close the stage:** update its status here and in the tracker/notes; stop. Don't push, deploy,
   or check out `main`/`production`.

Fresh-agent cost stays low because each runner reads only its plan step, the named files, and the
named skill — not this roadmap, the audit, the whole codebase, or `i18n/et.ts`/`ru.ts`.

## Stages

| Stage | Goal                                                                                                                                                | Task list                                                                          | Status                           | Gate / infra update                                                                                            |
| ----- | --------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- | -------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| 1     | **Foundation**: faster server tests, stable client harness, smaller mutation/drag modules                                                           | [`docs/plan-infra.md`](plan-infra.md)                                              | ready                            | full check green; client test helpers documented in `docs/structure.md`; no behaviour change                   |
| 2     | **Guides**: photo albums/topics linked from tasks, read marks, print                                                                                | [`docs/plan-guides.md`](plan-guides.md) (10 steps, already planned)                | ready (prereqs #064–#066 closed) | full check green after each step; migration ≥ next free number; manual phone check + print/PDF                 |
| 3     | **Runtime hardening**: one client "today" source, conditional `/data` polling/backoff, instruction alignment, optional `api.test.ts` split          | create `docs/plan-runtime.md` at stage start (issues via `report-issue` if needed) | planned                          | full check green; tests for date rollover and 304 polling; `AGENTS.md`/skills aligned; poll bandwidth measured |
| 4     | **Features**: #015 live progress on Team board, then user-reported/backlog issues                                                                   | log/plan issues via `report-issue`; add `docs/plan-*.md` for multi-step features   | backlog                          | per-issue full check + manual test; #015 depends on closed 008/010/011                                         |
| 5     | **Polish / scale (as needed)**: `ETag`-driven poll backoff, split `api.test.ts` for parallel runs, typed route body helper, schema/rows file splits | create plan when started                                                           | idea                             | only if profiling/feedback justifies; keep no-new-framework rule                                               |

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
