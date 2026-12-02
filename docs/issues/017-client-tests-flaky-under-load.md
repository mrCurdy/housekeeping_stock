# 017 — Client tests fail at random under high machine load

| Type | Severity | Area  | Size | Status | Depends on | Reported                          |
| ---- | -------- | ----- | ---- | ------ | ---------- | --------------------------------- |
| bug  | P2       | tests | S    | fixed  | –          | fixers of 002 and 004, 2026-12-02 |

**Kickoff:** `Fix issue 017 (docs/issues/017-client-tests-flaky-under-load.md) using the fix-issue skill.`

## Problem / request

In full `npm test` runs with a load average of ~6–16, one client test fails each run, a different one each time
(drag/keyboard UI tests; `MissingNames.test.tsx` twice). Each passes alone and the client suite passes with
`--maxWorkers=2`. Fixers lose time and a red run can hide a real failure.

## Evidence

- `client/src/pages/MissingNames.test.tsx:35,49,77` `findBy*` with the default 1000 ms timeout.
- `client/vite.config.ts` `test` block: no `testTimeout`, no worker limit, no `asyncUtilTimeout`.
- `client/src/test/setup.ts` (Testing Library setup).

## Expected

The full client suite passes reliably on a loaded machine without changing what the tests check.

## Plan

1. Reproduce: run `cd client && npx vitest run` 3× and note the failures and their messages (timeout vs assertion).
2. If they are `findBy`/`waitFor` timeouts: raise Testing Library's `asyncUtilTimeout` (e.g. 3000 ms via `configure` in
   `src/test/setup.ts`) and, if needed, cap `maxWorkers` in `vite.config.ts` `test` (e.g. half the CPUs). If one test is truly
   order-dependent, fix that test instead.
3. No change to app code.

## Tests first

Not a new test: the acceptance check is 3 consecutive full `cd client && npx vitest run` passes (paste the summaries).

## Files likely touched

- `client/src/test/setup.ts`, `client/vite.config.ts`, maybe one test file

## Docs to update

`ui` skill "client tests" line if the timeout or worker setting changes.

## Manual check

None.

## Resolution

Raised Testing Library `asyncUtilTimeout` to 4000 ms (`client/src/test/setup.ts`) and set `testTimeout: 15000` in `client/vite.config.ts`. No worker cap, no app code changed. 3 consecutive client runs passed (23 files, 210 tests each) and the full check is green. The flake did not reproduce at load ~3, so the fix is the planned preventive one. `ui` skill line updated.
