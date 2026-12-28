---
name: run-hardening
description: Run the hardening phase in docs/plan-hardening.md from the main session - per ticket a fresh tester, then per issue a fresh issue-fixer and a reviewer, one agent at a time. Use when the user says "run hardening", "start the testing phase", "do ticket Hnn".
---

# Run the hardening phase

The main session is the dispatcher: it codes and tests nothing, and runs **one agent at a time**.

## Preflight

Branch is not `main`/`production`; no modified tracked files (untracked files that were there
before are fine and are never staged). Note the start commit.

## Loop, per unticked ticket in order

1. **Test:** fresh `tester`: `Test ticket Hnn of docs/plan-hardening.md.`
2. **Verify:** new `Test Hnn:` commit, ticket ticked, issues in the Open table.
3. **Fix** this ticket's P0 then P1 issues, each:
   - fresh `issue-fixer`: `Fix issue NNN (docs/issues/NNN-slug.md).` Verify commit and closed row.
   - fresh `reviewer`: `Review commit <hash> for docs/issues/NNN-slug.md.`
   - `CHANGES` → add the BLOCKING list to the issue file under `## Review`, set the row back to
     Open, one fresh fixer (`Fix the Review section of issue NNN`), one fresh reviewer. Still
     `CHANGES` → stop and show the user.
   - FOLLOW-UP lines → log as issues (`report-issue` step 1).
4. P2 issues stay open; offer them at the end of the phase.
5. Close each agent when it reports (`TaskStop`; "not running" is fine). Report 2–3 lines per ticket.

Stop on `BLOCKED`/`FAILED` or a failed verification. A P0 that needs a product decision: ask the
user before fixing. `PARTIAL` → one more tester for the listed points.

## End of phase

Fill `docs/hardening/report.md` from the coverage files (points checked, defects by severity, fixed,
open, questions), run the full check once, commit, tell the user. No push, merge or deploy; no
manual-test session unless asked.
