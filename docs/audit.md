# Project audit — 2026-12-18

Whole-project review requested before planning the next stages. Baseline: branch `oc-study` at
`f7e5ec2` (issue #081). Audit only — no application code changed.

## Baseline checks

| Command                          | Result                                                                                                   |
| -------------------------------- | -------------------------------------------------------------------------------------------------------- |
| `npm run lint`                   | clean                                                                                                    |
| `npm run typecheck`              | clean                                                                                                    |
| `npm test -w shared`             | 8 files, 151 tests, ~1.3 s                                                                               |
| `npm test -w server`             | 25 files, 198 tests, **153 s**                                                                           |
| `npm test -w client`             | 39 files, 408 tests, ~59 s — **1 failed in the full run** (passes alone)                                 |
| `npm run test` (concurrent load) | one flaky failure: `Settings.test.tsx` → "Excel with rooms but no items downloads a workbook" (line 407) |

Size (source, excluding tests): `shared/src` ~2.6k lines, `server/src` ~5.1k, `client/src` ~16.9k.
Largest source files: `client/src/context/stock/mutations.ts` (988), `server/src/db/sqlite/rows.ts`
(854), `shared/src/schemas.ts` (808), `client/src/i18n/{en,et,ru}.ts` (~830 each),
`shared/src/team.ts` (619), `server/src/db/sqlite/team.ts` (468). No `TODO`/`FIXME`/`HACK` markers.
No CI workflow (`.github/workflows` absent).

## Strengths

- **Clean layering and single sources of truth.** Pure rules live in `shared/src/*` and are used by
  both client and server; routes only see the `Db` interface (`server/src/db/types.ts`); SQL is
  confined to `server/src/db/sqlite/`. Stock totals are never stored. No accidental framework creep
  and no unnecessary dependencies.
- **Security model is deliberate and mostly server-first.** PINs are scrypt-hashed with per-PIN
  salts; session tokens are stored as SHA-256 hashes (`server/src/auth/sessions.ts`); cookies are
  `httpOnly`, `sameSite=lax`, `secure` under HTTPS; login has a 10-wrong-PIN / 15-min limiter;
  `allow(perm)` is applied per route/router and the permission matrix is checked server-side; QR
  revocation kills its sessions. Backups exclude auth rows. Restores and old JSON imports are
  validated with zod (`backupSchema`) and tested.
- **Strong documentation-for-agents workflow already exists.** `docs/structure.md` ("Where to change
  X" + file map + API routes), `docs/behaviour.md`, skills (`ui`, `i18n`, `sqlite-db`, `auth`,
  `fix-issue`, `plan-step`, `run-stage`, `manual-test`), and a single-shared-DB regression suite
  (`server/tests/api.test.ts`). The new `AGENTS.md` distils this for OpenCode.
- **Pragmatic robustness choices.** No foreign keys so restored backups can reference deleted rows;
  append-only numbered migrations; daily JSON backups plus restore; graceful shutdown; production
  health endpoint exposes `builtAt`/`commit` so stale builds are visible; lazy-loaded `exceljs` and
  `qrcode` chunks; local-date strings (`YYYY-MM-DD`) everywhere.
- **Client UX consistency.** Semantic color tokens (no raw colors), dark mode, i18n key parity
  enforced by `client/src/i18n/i18n.test.tsx`, shared UI primitives in `components/ui/`, and
  optimistic mutations with rollback/reload in `StockContext`.
- **Good product-level safeguards.** Deleting is confirmed, server rejects duplicates/conflicts via
  typed sentinels (`HttpError` / `found()`), settings validation covers threshold pairs and role
  permissions, and `manual-test` gives real-device verification without touching live data.

## Weaknesses and risks

1. **Server tests are slow because every test pays production scrypt cost.** `server/src/auth/pins.ts`
   hashes with Node's default scrypt (`N=16384, r=8, p=1`) and every `setup()` seeds three PINs,
   then each login/role check verifies them. 198 server tests take 153 s serial
   (`server/vitest.config.ts` sets `fileParallelism: false`). This is the main test-throughput
   bottleneck and encourages long feedback loops.
2. **One flaky client test in the full run.** `client/src/pages/Settings.test.tsx:404` ("Excel with
   rooms but no items downloads a workbook") failed in the full client suite with
   `Unable to find role="button" and name "Excel"`, then passed when run alone in 4.5 s. The test
   mixes a hand-built provider stack (`settings()` at lines 20–32) with `waitFor` + `getByRole`
   around an async lazy Excel action (`waitFor` timeout 10 s, test timeout 15 s). Likely an
   async-render/order race rather than a product bug, but it makes "full check green" unreliable.
3. **Duplicated client test harness.** `mockApp`/`stockFixture` exist
   (`client/src/test/fixtures.ts`) and most page tests render `<App/>` (which owns providers), but
   `Settings.test.tsx` builds the provider tree by hand and has its own `dataApi`; `StockContext.test.tsx`
   has a second `fakeApi`; browser shims (`matchMedia`, `HTMLDialogElement.showModal/close`,
   `scrollTo`, `history.replaceState`, `localStorage`) are repeated in many test files. There are
   ~105 hand-written route checks across client tests. A small shared render/stub/fixture helper
   would reduce repetition and make the flaky test easy to fix.
4. **`client/src/context/stock/mutations.ts` is a 988-line monolith.** It already groups code into
   `setupMutations`, `dailyMutations`, `checklistMutations`, `settingsMutations`, `roomMutations`,
   `roomSetupMutations`, and `teamMutations`, but all live in one file (~60 methods). It is the
   most merge-conflict-prone file in the app and expensive to load/edit in a cold agent session.
   Splitting by area (preserving a barrel export and the `StockMutations` interface) is mechanical
   and low risk.
5. **Drag logic is duplicated across three hooks.** `client/src/lib/useDragSort.ts` and
   `client/src/lib/useListsDragSort.ts` duplicate pointer-drag auto-scroll
   (`useDragSort.ts:80-81`, `useListsDragSort.ts:89-90`), geometry/midpoint calculations, and the
   `EDGE` concept; `client/src/pages/team/useDragAutoScroll.ts` repeats edge scrolling for native
   HTML5 drag with a different constant (`EDGE=48` vs `64`). Pure edge-step/midpoint helpers would
   let the two pointer hooks share one implementation and keep native drag separate.
6. **Multiple "today" sources on the client.** `DateContext.tsx` maintains `today` across midnight
   (fixing #061), yet components and mutations still call `formatDate(new Date())` directly in ~10
   places (e.g. `pages/team/RoomPicker.tsx:32`, `pages/team/DayColumn.tsx:67`, `LastDone.tsx:18`,
   `TaskCard.tsx:276`, `pages/myday/TaskCard.tsx:59`, `pages/Cleaning.tsx:36`,
   `context/stock/mutations.ts:541`). The server's "today" uses the `TZ` setting (default
   `Europe/Tallinn`), while browser dates follow the device timezone; at midnight or with a device
   in another timezone a click can target a different day than the page shows. Hook paths should
   consistently use `useDate().today` / `todayLocal` semantics, and mutation handlers should take
   an explicit date where possible.
7. **Instruction-file split.** `AGENTS.md` (new, uncommitted) coexists with `CLAUDE.md` (longer),
   and `.claude/skills/*` + `.claude/agents/*` still say "CLAUDE.md is already loaded" (10
   references). In OpenCode, `AGENTS.md` is the loaded file; the two can drift. Decide whether
   `AGENTS.md` is canonical and update skill wording (or keep `CLAUDE.md` as a symlink/pointer) so
   cold agents read the same rules.
8. **Full-dataset polling.** `StockContext` polls `GET /data` every 15 s (`POLL_MS`) and on window
   focus, pausing when hidden/typing and skipping overlapping requests (good). Every poll sends the
   full JSON payload with `Cache-Control: no-store` and no conditional check; for a small hotel it
   is fine, but an `ETag`/`304` (or revision counter) would cut bandwidth and wakeups on mobile
   without changing the architecture.
9. **Low-priority repetition on the server.** 52 route call sites do `validateBody(schema)` then
   `req.body as XInput` (e.g. routes using `validateBody` across `routes/*.ts`); routes already
   share `namedRouter` (`routes/setup.ts:22`), `orderedRoutes` (`routes/rooms.ts:50`), `found()` and
   `param()`. A small typed validated-body accessor would remove casts but is cosmetic. Similarly,
   `shared/src/schemas.ts` (808 lines, 94 schema/type exports) is manageable but could be split by
   area when touched; no urgency.
10. **Shared-DB regression file limits parallel test runs.** `server/tests/api.test.ts` uses one
    DB for the whole file by design (`docs/structure.md`, `AGENTS.md`), and `fileParallelism:
false` serializes all server files. Cheap test scrypt alone should make the suite much faster;
    splitting `api.test.ts` into domain files with `setup()` is an optional later improvement if
    parallel execution is wanted.

## Repeated-code catalogue

| Pattern                                  | Where                                                                            | Suggested action                                |
| ---------------------------------------- | -------------------------------------------------------------------------------- | ----------------------------------------------- |
| Provider stack / fake API route tables   | `Settings.test.tsx:20-32, 322-329`; `StockContext.test.tsx:32-48`; other tests   | Shared client test render/API helper            |
| Browser shims in `beforeEach`            | `Rooms.test.tsx`, `Stock.test.tsx`, `Checklist.test.tsx`, `Profiles.test.tsx`, … | Shared test setup helper                        |
| Area mutation groups in one file         | `client/src/context/stock/mutations.ts`                                          | Split into `context/stock/*` with barrel export |
| Pointer auto-scroll + midpoint geometry  | `useDragSort.ts`, `useListsDragSort.ts`, `useDragAutoScroll.ts`                  | Shared pure drag geometry/scroll helpers        |
| `formatDate(new Date())` for "today"     | ~10 client components/mutations vs `DateContext.tsx`                             | Use `useDate().today` / explicit date parameter |
| `validateBody(...)` + `req.body as T`    | 52 call sites in `server/src/routes/`                                            | Typed validated-body helper (optional)          |
| `orderedRoutes` / `namedRouter` patterns | Already extracted in `routes/rooms.ts`, `routes/setup.ts`                        | Keep; reuse for new named tables                |
| Session/auth checks                      | Centralized in `auth/middleware.ts` + route-level `allow(perm)`                  | No duplication to remove                        |

## Optimisation ideas (ranked)

| Idea                                                     | Impact                                  | Risk / effort | Where                                |
| -------------------------------------------------------- | --------------------------------------- | ------------- | ------------------------------------ |
| Param-aware PIN hashes + cheap scrypt in `NODE_ENV=test` | Server tests ~2–5× faster               | Low/medium    | `auth/pins.ts`                       |
| Fix flaky Excel test + client test helpers               | Trustworthy full check; less repetition | Low           | `client/src/test/`                   |
| Split `mutations.ts` by area (barrel export)             | Smaller agent context, fewer conflicts  | Low           | `client/src/context/stock/`          |
| Share pure drag scroll/geometry helpers                  | One place for drag math                 | Low           | `client/src/lib/`                    |
| Use one client "today" source                            | Correct midnight/timezone clicks        | Medium        | client hooks/pages                   |
| `ETag`/`304` on `GET /data` + gentle poll backoff        | Less mobile traffic/battery             | Low/medium    | `routes/data.ts`, `StockContext.tsx` |
| Split `api.test.ts` into domain files                    | Optional parallel server tests          | Medium        | `server/tests/`                      |
| Align `AGENTS.md` / `CLAUDE.md` and skill references     | Consistent cold-agent rules             | Low           | `.claude/`, root docs                |

## Recommended order

1. **Foundation stage** (`docs/plan-infra.md`): server test speed → client test harness + flaky
   test → split mutations → share drag helpers. Each step is test-first, one fresh step-runner
   agent, one commit, full check green.
2. **Guides stage**: existing `docs/plan-guides.md` (10 steps; prerequisites #064–#066 are already
   closed, take the next free migration number).
3. **Runtime hardening stage** (plan when started, via `report-issue` / a stage plan): client
   today consistency, `/data` conditional polling, optional `api.test.ts` split, instruction-file
   alignment.
4. **Feature stage**: #015 "Live progress on the admin's Team board" (log/plan via `report-issue`
   when the stage starts) and then follow-up product issues from manual testing.
