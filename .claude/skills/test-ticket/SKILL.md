---
name: test-ticket
description: Test one hardening ticket (docs/plan-hardening.md) - every function point, abuse cases, coverage file, it.fails repro tests and issues for defects, one commit. Used by the tester agent; also when the user says "test ticket Hnn".
---

# Test one ticket

## Routine

1. **Scope.** Read the ticket in `docs/plan-hardening.md`, the area skill it names and the matching
   section of `docs/behaviour.md` / routes in `docs/structure.md` (`grep -n`, then `sed -n`). Read
   big files by section.
2. **List the function points** first, in `docs/hardening/Hnn.md`: every route, control, rule and
   state change in scope, taken from the code (`grep -n` the router and schemas), not only from the
   ticket. One table row each.
3. **Check each point** where it applies:
   happy path · no session · each role and a member · wrong/missing/huge/odd input · unknown or
   someone else's id · repeated and concurrent calls · failure half way (is it atomic?) · what the
   response, logs and errors reveal · what is left in the DB (orphans, nulls, empty records).
4. **Test** with Vitest: server `server/tests/harden.<area>.test.ts` (`tests/helpers.ts`), client
   `harden.<area>.test.tsx` next to the page, rules in `shared/src`. Don't repeat what existing
   tests already assert: cite them in the coverage row. Run only your files.
5. **A defect** = behaviour that contradicts CLAUDE.md, `docs/behaviour.md`, the role matrix, or
   loses, corrupts or leaks data. Prove it: write the test for the **correct** behaviour as `it`,
   run it, check it fails on that assertion (not a typo or setup error), then mark it
   `it.fails('#NNN: …')`. The suite stays green and the fixer turns it back into `it`.
   No proof possible (deploy script, config) → give `file:line` evidence in the issue.
6. **Log** one issue per root cause: `docs/issues/NNN-slug.md` from the template (Evidence, Expected,
   "Tests first" = the `it.fails` test's file and name), row in the Open table. Next ID = highest
   in `docs/ISSUES.md` + 1; check the open rows to avoid duplicates.
   P0 = access without permission, data leak or data loss · P1 = wrong data or a broken function ·
   P2 = hardening and cosmetics.
7. **Record.** `docs/hardening/Hnn.md`:

   ```
   # Hnn — title (YYYY-MM-DD, at <short hash>)
   | Function point | Checks | Result (ok / #NNN / not checked) | Evidence (test or file:line) |
   ## Questions
   ```
   Tick the ticket in the plan (leave it unticked if `PARTIAL`).
8. **Full check once:** `npm run lint && npm run typecheck && npm test 2>&1 | tail -40` (foreground,
   `timeout: 600000`, no polling).
9. **Commit once**, by path: tests, coverage file, plan, issues, `ISSUES.md`: `Test Hnn: <title>`
   with the attribution trailer. Never `git add -A`.
