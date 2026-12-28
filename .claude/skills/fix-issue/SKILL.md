---
name: fix-issue
description: Fix exactly one logged issue (docs/issues/NNN-*.md) in one cold session, test first, full check green, tracker updated, one commit. Used by the issue-fixer agent; also when the user says "fix issue NNN" or "next issue".
---

# Fix one issue

One session = one issue. The issue file is the brief. CLAUDE.md is already loaded: don't re-read it.

1. **Pick.** Open `docs/issues/NNN-*.md`. For "next issue": the first `open` row in
   `docs/ISSUES.md` by severity whose "Depends on" are all closed.
2. **Load only what the issue names**: its Evidence and Files, the area skills in its Plan
   (`sqlite-db`, `auth`, `ui`, `i18n`), the named section of `docs/behaviour.md`. Anything else:
   `grep -n`, then `sed -n 'A,Bp'`. Never explore broadly, never spawn agents. Same token rules as
   the `plan-step` skill ("Ways to save tokens").
   **Big files are read by section, never whole:** the `ui`, `sqlite-db`, `auth` and `i18n` skills,
   `docs/behaviour.md`, `docs/structure.md`, `en.ts`/`et.ts`/`ru.ts`, `StockContext.tsx` and big test
   files: `grep -n '^## \|^### ' <file>` (or grep the name you need), then `sed -n 'A,Bp'` that part.
   Skip the Evidence files you don't change.
3. **Still real?** If the code already does it, or the issue is wrong: set `wontfix`/`fixed` with a
   note in Resolution, move the row to Closed, commit the tracker, stop.
4. **Mark `in-progress`** in the Open table.
5. **Tests first.** Write the tests from "Tests first" (server: new `server/tests/<feature>.test.ts`
   with `tests/helpers.ts`; client: `*.test.tsx` next to the page with `src/test/fixtures.ts`;
   rules: `shared/src/*.test.ts`). Run only that file and confirm it fails **for the right reason**
   (missing route/field/text, wrong status), not a typo:
   `cd server && npx vitest run tests/<file>.test.ts` (same for `shared/`, `client/`).
   **A tester's issue** already has the test as `it.fails('#NNN: …')`: change it to `it`, see it
   fail for the reason in the issue, then fix. Never delete or weaken it; if the test itself is
   wrong, say why in Resolution. If `it.fails` already passes as `it`, the defect is gone (step 3).
   **Review round** (the issue has a `## Review` section): fix only its blocking points, each with a
   test, as a new commit `Issue #NNN: review fixes`; add one line to Resolution.
6. **Implement** the Plan with the area skills, in the CLAUDE.md layer order, until the tests pass.
   Functional tests only: no browser, screenshots or servers. The user checks looks by hand.
7. **Scope discipline.** Anything else you notice becomes a new issue file (next free ID, row in
   Open), not part of this diff. If the fix is clearly bigger than one session, do the first part,
   split the rest into a new issue, and say so.
8. **While working, run only your test files** (one workspace, `npx vitest run <files> 2>&1 | tail -30`);
   no full suite, no repeated `npm run typecheck` per edit (`npx tsc --noEmit -p <workspace>` once if needed).
   Never `npm run format` on the repo: `npx prettier --write <your files>`.
   **Full check once:** `npm run lint && npm run typecheck && npm test 2>&1 | tail -40`. Paste
   failures. A failure outside your diff (fails on the previous commit too): note it, log an issue,
   carry on. If it fails in your diff: fix, rerun only the failing files, then the full check one
   last time. Edits after the full check (lint fixes, docs) need only lint + the touched files' tests.
   **Waiting for a check** (see "Running checks" below).
9. **Record:**
   - Resolution in the issue file: 3–6 short lines (what changed, tests, decisions that differ);
   - row: status `fixed`, moved from Open to the end of Closed with the Manual check in short;
   - `docs/structure.md` / `docs/behaviour.md` / the skill named in "Docs to update", per CLAUDE.md:
     edit only the affected sentence or add one short line (`grep -n` to find it); never rewrite or
     re-read a whole section.
10. **Commit once** on the current branch. Stage only your diff, `docs/ISSUES.md` and your issue
    file by path (`git add <paths>`, never `git add -A`/`.`: the dispatcher may have queued other
    untracked issue files). Include the dispatcher's uncommitted `ISSUES.md` rows: `Issue #NNN: <title>`, with the attribution trailer. If git has no
    identity, use `git -c user.name=… -c user.email=…` from `git log -1 --format='%an %ae'`; never
    change git config. Never push.
11. **Stop.** Report what was fixed, the tests added, and what to check by hand.

## Running checks

The full check takes about 3 minutes, longer than the Bash tool's default 2-minute timeout.

- Run it in the **foreground** with the Bash `timeout` parameter set to `600000`. No `&`, no
  `run_in_background`, no watch mode.
- **Never poll** with `pgrep`, `sleep` loops or the Monitor tool. `pgrep -f vitest` matches the
  loop's own command line, so it never ends.
- If the harness moves a command to the background anyway, wait for its completion notification
  and then read its output file once.

## Keeping it cheap

- Read each file once. Don't re-read after an edit, and don't `cat` a file you already have.
- Use `grep -n` to locate, `sed -n 'A,Bp'` to read. Add `| tail -30` to commands.
- Read one existing test file's setup (first ~40 lines), not whole test suites.
- No exploratory runs of the full suite. Only your test files until the single full check.
