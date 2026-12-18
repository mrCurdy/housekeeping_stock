# Plan: Foundation (Stage 1)

Do one step per session with the `plan-step` skill ("do step N of docs/plan-infra.md"), or all of
them with `run-stage`. Every step ends green (`npm run lint && npm run typecheck && npm test`), keeps
product behaviour unchanged, updates docs in the same commit, and makes one commit named for the
step. Steps run in order (Step 2 uses no Step 1 output but follows it; finish Step 1 first for a
faster check on later steps). Prerequisite: `git status --porcelain` empty and on a working branch
(not `main`/`production`).

## Context

The audit (`docs/audit.md`) found no correctness emergency. The infrastructure costs are: 198 server
tests take ~153 s because every test pays production scrypt cost; one client test is flaky in the
full suite and client test setup is duplicated; `client/src/context/stock/mutations.ts` is a 988-line
monolith; drag geometry/auto-scroll is repeated across hooks. This stage removes those costs without
changing what the app does.

## Steps

- [x] **1. Fast PIN hashing in tests with a backward-compatible hash format** (skill `auth`)
  - `server/src/auth/pins.ts`: store the scrypt parameters in new hashes, e.g.
    `scrypt$<N>$<r>$<p>$<salt hex>$<key hex>`; `verifyPin` must still read existing 3-part hashes
    (`scrypt$<salt hex>$<key hex>`) using Node's defaults (`N=16384, r=8, p=1`). `hashPin` keeps those
    production defaults when `NODE_ENV !== 'test'`, and uses a cheap test cost (e.g. `N=1024, r=8,
p=1`) when `NODE_ENV === 'test'` (Vitest sets it; helpers pass `NODE_ENV: 'test'` to config).
    Keep the stored value a single string and never store a plaintext PIN.
  - Tests first in `server/tests/auth.test.ts` (or a new `server/tests/pins.test.ts`): old 3-part
    hash verifies with the right PIN and rejects a wrong one; new hash round-trips and includes its
    parameters; `hashPin` in test is cheap and `verifyPin` rejects malformed hashes. Confirm the new
    format test fails before implementing. Run `cd server && npx vitest run tests/auth.test.ts` while
    iterating.
  - Acceptance: `npm test -w server` is still fully green and completes noticeably faster than the
    ~153 s audit baseline (expect at least ~2×; record the measured time in the step report).
  - Docs: update the `auth/pins.ts` line in `docs/structure.md` (and the `auth` skill if it names the
    hash format). Don't change env vars or config.

- [ ] **2. Shared client test harness and fix the flaky Excel test** (skills `ui`, maybe `i18n` only if text changes)
  - Reproduce the full-run failure first: `cd client && npx vitest run` fails intermittently on
    `Settings.test.tsx` → "Excel with rooms but no items downloads a workbook" (line ~407, missing
    `Excel` button). Passes alone. Find the race and make the test deterministic.
  - Add a reusable helper (e.g. `client/src/test/render.tsx` or extend `client/src/test/fixtures.ts`)
    that wraps the provider stack used by page tests (`I18nProvider`, `ThemeProvider`, `ToastProvider`,
    `ConfirmProvider`, `AuthProvider`, `DateProvider`, `StockProvider`) and installs the common jsdom
    shims (`matchMedia`, `<dialog>` `showModal`/`close`, `Element.prototype.scrollTo`) in one place;
    add a helper to build the common `/auth/me`, `/data`, `/data?full=1`, `/auth/qr`, `/restore` API
    routes on top of `mockApi`. Keep existing exports (`mockApp`, `stockFixture`, `mockApi`) working.
  - Refactor `client/src/pages/Settings.test.tsx`'s hand-built `settings()` wrapper and local
    `dataApi` to use the helper (wait for the page's data buttons asynchronously rather than
    `getByRole` inside `waitFor`), and use the shim helper in at least one other page test to prove it.
    No product code change unless the flake exposes a real bug (then stop and report `BLOCKED`).
  - Tests: full client suite (`cd client && npx vitest run`) green twice in a row, including the
    Settings Excel test.
  - Docs: add `client/src/test/` helpers to the `docs/structure.md` file map; mention the helper in
    `docs/structure.md`'s client tests note.

- [ ] **3. Split `mutations.ts` into area modules** (skill `ui`)
  - `client/src/context/stock/`: create small modules that preserve the existing grouped functions:
    `shared.ts` (`Deps`, `Edit`, `Send`, `editData`, area helpers), `setup.ts`, `daily.ts`,
    `checklist.ts`, `settings.ts`, `rooms.ts`, `roomSetup.ts`, `team.ts`. Keep `mutations.ts` as the
    public barrel (`StockMutations` interface, `editData`, `createMutations`, `useMutations`) so
    `StockContext.tsx` and `mutations.ts` importers need no changes. No behaviour, request, toast,
    optimistic-copy or type changes.
  - Tests first: run `client/src/context/StockContext.test.tsx` as the baseline; add a small test
    that imports the barrel and exercises one mutation through `useMutations`/`StockContext` (e.g.
    a room or settings mutation) so the new module boundary is covered before moving code.
  - Verify with `cd client && npx vitest run` (full client suite).
  - Docs: update the `client/src/context/` entry in `docs/structure.md`; update the `ui` skill only
    if it names `mutations.ts`/its line layout.

- [ ] **4. Share drag geometry and edge-scroll helpers** (skill `ui`)
  - Add pure helpers under `client/src/lib/` (e.g. `dragScroll.ts`): edge auto-scroll step from
    pointer position/viewport/edge, and the row-rect midpoint/placement calculation used by the
    pointer hooks. Add unit tests first for the pure helpers (inside edge = no scroll, above/below
    edge = step in the right direction, boundaries, midpoint placement).
  - Refactor `client/src/lib/useDragSort.ts` and `client/src/lib/useListsDragSort.ts` to use the
    helpers and remove the duplicated auto-scroll blocks/geometry; keep their public return shapes
    and exports (`EDGE`, `useDragSort`, `useListsDragSort`) unchanged. Optionally let
    `client/src/pages/team/useDragAutoScroll.ts` use the same edge-step helper while keeping native
    HTML5 drag behaviour and its own edge value.
  - Verify all existing drag/team/stock client tests pass; add no UI behavior change.
  - Docs: add the new helper to the `docs/structure.md` lib map; update the `ui` skill if it lists
    the drag helpers.

## Later (not in this plan)

From the audit / roadmap Stage 3+: one client "today" source (`useDate().today` instead of ~10
`formatDate(new Date())` calls), `ETag`/304 conditional `/data` polling + backoff, splitting
`server/tests/api.test.ts`, aligning `AGENTS.md`/`CLAUDE.md` and skill references, and #015 live
progress on the Team board.
