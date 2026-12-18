# AGENTS.md

Fomka: a hotel housekeeping stock/checklist/team app. npm workspaces (`shared`, `server`, `client`),
SQLite, React 19 + Express 5. Don't explore the tree: `docs/structure.md` has the file map, the API
routes and the "Where to change X" table; `docs/behaviour.md` has the data model and the rules.
`CLAUDE.md` (still on disk) is the longer version of this file; a task's skill (`ui`, `i18n`,
`sqlite-db`, `auth`, …) has the concrete patterns.

## Commands

```bash
npm install
npm run dev                              # API :3000 (tsx watch) + Vite :5173 (proxies /api)
npm run lint && npm run typecheck && npm test   # green before a commit
npm test -w server -- -t "room"          # one test by name (also shared/, client/)
npx vitest run -t "..."                  # same, from inside a workspace
npm run seed -- --force                  # demo data into an empty DB (old data → data/backups/)
npm run build && npm start               # prod: built server also serves client/dist
```

- `npm start` runs `server/dist`, not source. If the app ignores a change, check what serves :3000:
  `curl -s localhost:3000/api/health` (`builtAt`, `commit`; `"source"` when run from source).
- Prettier: single quotes, 100 cols, trailing commas (`npm run format`).
- `data/` is gitignored and holds the live DB (`data/stock.db`) — never open, edit or commit it.
- First-start PINs: admin `1234`, housekeeper `1111`, reception `0000`; a QR link logs a phone in as
  the housekeeper. `npm run seed` adds team members Anna `2001` and Maria `2002`.

## Architecture facts that change how you code

- `shared` is imported as **TS source** (`exports: ./src/index.ts`); it is never built. The server
  bundles it (`noExternal` in `server/tsup.config.ts`).
- Pure business rules live in `shared/src/` (`stock.ts`, `checklist.ts`, `rooms.ts`, `team.ts`,
  `names.ts`, `prune.ts`) and are used by both sides. Change a rule there plus its `*.test.ts`, not
  inside a component or route.
- Routes use only the `Db` interface (`server/src/db/types.ts`); SQL exists only under
  `server/src/db/sqlite/`. Migrations are numbered and append-only — never edit an applied one. No
  foreign keys (restored backups may point at deleted rows).
- Stock totals are never stored; they always come from `createStockMath`. Dates are local
  `YYYY-MM-DD` strings via `formatDate` — never ISO/UTC, never `new Date().toISOString()` slices.
- Every `/api` route except `health`, `auth/login`, `auth/link` needs a session, and every new route
  needs `allow(perm)`. Hiding a button is not authorization.
- Errors only via `HttpError` / `found()` (`server/src/lib/`); never `res.status(4xx)`. Repo
  sentinels `'duplicate'`, `'last'`, `'notEmpty'` → 409.
- Pages never redirect by role: a `NAV` entry's `perm` and `AppShell` do that.
- No new framework or library (ORM, state manager, i18n library, CSS-in-JS, sockets) without asking.
- UI text is never hard-coded: add to `client/src/i18n/en.ts` and the same key in `et.ts` + `ru.ts`.
  Those files are ~830 lines each — don't read them whole; use the `i18n` skill. Only semantic
  colour tokens (`bg-surface`, `text-fg-muted`), never raw colours, or dark mode breaks.
- `exceljs` and `qrcode` are only ever `await import()`ed (lazy chunks), never top-level imports.
- Server "today" uses the `TZ` setting (default `Europe/Tallinn`), not UTC.

## Tests

- Server tests use `setup()` from `server/tests/helpers.ts`: a fresh app on a temp SQLite DB per
  call, logged in as admin via `api()`.
- `server/tests/api.test.ts` shares **one DB for the whole file** — new tests must create their own
  records rather than mutate existing ones. `fileParallelism: false`.
- Client tests are jsdom + Testing Library (`client/src/test/setup.ts`), `src/**/*.test.{ts,tsx}`.
- Write the test first for a logged issue; the fix is one commit.

## Workflow

- A new bug/feature/change is **not coded in the main session**: the `report-issue` skill plans and
  logs it (`docs/issues/NNN-*.md` + a row in `docs/ISSUES.md`, next ID ≥ 059), then one fresh
  `issue-fixer` agent per issue (test first, one commit), then a `manual-test` session on :5174.
- Larger work uses `docs/roadmap.md`: master session → one fresh stage agent per stage
  (`docs/plan-<stage>.md`) → one fresh issue agent per step/issue, one at a time. Agents are closed
  when finished (never resumed); master verifies each step's checkbox/commit/clean tree and never
  codes. Or log issues and dispatch (`report-issue` → `issue-fixer`) the same way. Audit:
  `docs/audit.md`.
- Load the matching skill before touching an area: `ui`, `i18n`, `sqlite-db`, `auth`,
  `report-issue`, `fix-issue`, `manual-test`, `plan-step`, `run-stage`.
- A change that adds a file, page or rule updates `docs/structure.md` / `docs/behaviour.md` (and the
  skill) in the same commit.
- Commit messages follow `Issue #NNN: area: summary` (see `git log`).

## Git and deploy

- `production` is the deploy branch; `./deploy.sh` on the server fast-forwards it, backs up the DB
  and rebuilds Docker with a health check. Don't push, don't check out `main`/`production`, and
  don't run `deploy.sh` or `docker` — `.claude/settings.json` denies them.
- `.env` sits at the repo root and is loaded by the server scripts
  (`--env-file-if-exists=../.env`); paths inside it resolve from `server/`. Document new env vars in
  `server/src/config.ts`, `.env.example`, `docker-compose.yml` and the README.
