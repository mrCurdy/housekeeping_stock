# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

"Fomka" (formerly "Stock Monitor") is a standalone tool for tracking a hotel's daily housekeeping stock (linens, amenities, etc.) per item. Part of the consumption comes from guest-group departures.

- It isn't connected to any hotel system.
- Login is a light 4-digit PIN: one PIN each for the admin, the housekeeper and reception, plus a QR link that logs a phone in as the housekeeper.
- Everything is stored in one SQLite file.

The user wants it simple and lightweight but easy to extend.

## Commands

```bash
npm install
npm run dev                  # server :3000 (tsx watch) + client :5173 (Vite, proxies /api). Develop with this
npm test                     # shared (stock rules) + server (API) + client (UI) tests, all Vitest
npm run typecheck && npm run lint
npm test -w server -- -t "room"   # a single test (or `npx vitest run -t "room"` inside shared/, server/ or client/)
npm run seed                 # demo hotel data + a team demo (members Anna PIN 2001, Maria 2002) into an empty DB (`-- --force` replaces it; old data → data/backups/pre-seed-*.json)
npm run build && npm start   # production (start sets NODE_ENV=production): the server also serves client/dist
docker compose up --build -d # http://localhost:3000, data in the app-data volume
```

Before committing: `npm run lint && npm run typecheck && npm test` (`npm run format` for Prettier).

First-start PINs: admin `1234`, housekeeper `1111`, reception `0000` (or `ADMIN_PIN`/`HOUSEKEEPER_PIN`/`RECEPTION_PIN` from `.env`, see `.env.example`). The DB is `data/stock.db`.

Deploying: the `production` branch is the deployable one; `./deploy.sh` on the server pulls it, copies the DB to `backups/stock-<time>.db`, rebuilds the Docker image and rolls back if the health check fails. Getting develop onto `production` is the `release` skill.

If the app behaves unlike the code (e.g. the server ignores a new field), check what is serving :3000 before debugging: `curl -s localhost:3000/api/health`. `builtAt` older than the change (or `npm start` running `dist/`) means a stale build. Restart it or use `npm run dev`. From source it shows `commit: "source"`. `timeZone` is the zone the server's "today" uses (Docker: `TZ`, default Europe/Tallinn).

## Where to look

- **`docs/structure.md`** has the "Where to change X" table, the file map and the API routes. Read it instead of exploring the tree.
- **`docs/behaviour.md`** has the data model, the stock calculation, the per-page behaviour and the known weak spots. Read only the section a change touches.
- Skills:
  - **`ui`**: any client work (pages, components, a new data change through `StockContext`, styling, phones, client tests).
  - **`i18n`**: any visible text.
  - **`sqlite-db`**: storage, migrations, repo methods.
  - **`auth`**: routes, guards, roles, PINs, QR.
  - **`report-issue`**: the default for any new bug, feature or change the user describes (see Workflow).
  - **`fix-issue`**: one logged issue, test first, one commit (run by the `issue-fixer` agent).
  - **`review-change`**: read-only review of one commit (run by the `reviewer` agent).
  - **`manual-test`**: the user's test script (`docs/manual-test.md`) and an isolated app copy on :5174, only when asked.
  - **`plan-step`**: doing one step of a `docs/plan-*.md`.
  - **`run-stage`**: finishing all unchecked steps of a `docs/plan-*.md`, each by a fresh `step-runner` agent (`.claude/agents/`), stopping on any failure.
  - **`release`**: getting `develop` onto `production`.

## Workflow

The main session only manages: all work (planning, code, tests, docs, commits) goes to agents. At most two at once, and only one writes in the main tree (a second one uses a worktree).

When the user writes a new issue (bug, feature, change, screenshot):

1. **Plan and log** it (`report-issue`): one issue per root cause in `docs/issues/NNN-*.md` + a row in `docs/ISSUES.md`, with a layered plan and the tests to write first. Ask the user only the decisions that are theirs.
2. **Fix** each issue with a **fresh `issue-fixer` agent**, test first, one commit each; a fix touching server, shared, auth or data flow then gets a read-only `reviewer`. Stop the agent (`TaskStop`) as soon as it reports; never reuse it for the next issue.
3. **Manual test** (`manual-test`) only when the user asks for it.

A request too big for ~3 issues becomes a numbered issue series (one stage) or a `docs/plan-<topic>.md` run with `run-stage`. Delete a plan once all its steps are done (git keeps it). `docs/plan-guides.md` is the user's own: fixers never edit it.

## Architecture

npm workspaces, structured like the full-stack TypeScript template in `../boilerplate` (`~/Projects/boilerplate`, next to this repo). It's for reference only: don't modify it unless asked. Socket.io, the Postgres/MySQL drivers, user accounts and the appearance customizer were left out on purpose. Auth is a small PIN/role layer of its own.

- **`shared/src/`** (`@app/shared`, imported as TS source by both sides):
  - types and zod schemas (`StockData` is also the backup format);
  - the role matrix `can(role, perm)`;
  - the pure rules: `createStockMath` (stock) and the `checklist.ts` task history, used by both the server and the client's optimistic updates.
- **`server/src/`** (Express 5):
  - `config.ts` validates the env with zod.
  - Routes use only the `Db` interface (`db/types.ts`). Its one driver is `db/sqlite/`: every change runs in one transaction, and before the first change of each day a JSON snapshot goes to `data/backups/db-YYYY-MM-DD.json`.
  - `auth/` has the PIN hashes, the session cookie and the `allow(perm)` guard. Every `/api` route except `health`, `auth/login` and `auth/link` needs a session.
  - A missing row → `HttpError.notFound` via `found()`.
- **`client/src/`** (React, Vite, Tailwind 4, React Router):
  - `AuthContext` shows the PIN screen until there is a session.
  - `StockContext` holds the dataset and every mutation. A change shows on screen at once, sends one small request, and on failure shows a toast and reloads. It also polls every 15 s.
  - `DateContext` holds the selected day. `I18nContext` serves en/et/ru.
  - Pages are lazy routes in `App.tsx`, listed in `NAV` in `AppShell.tsx`. The UI kit is `components/ui/`.

A new feature goes through the layers in this order: types/zod in `shared/src/` → a method on `Db` (`db/types.ts`) and in its area file in `db/sqlite/` (`items.ts`, `tasks.ts`…) → a route in `server/src/routes/`, mounted in `app.ts`, with `allow(perm)` → page, route in `App.tsx`, `NAV` entry → text in en/et/ru, tests in `server/tests/`.

## Rules

- The long-printed QR code must keep working: no change to the link format, token hashing or `qr_links` rows, no expiry, no forced HTTPS, host or port change (`server/tests/qr.compat.test.ts`).
- Dates are local `YYYY-MM-DD` strings (`formatDate`), never ISO/UTC.
- Stock totals are never stored: they always come from `createStockMath`.
- Stored data contains only real values: no nulls, no empty records, no 0 departures (`normalizeStockData`).
- Never hard-code UI text. Use `t` from `useI18n()` and add it in all three languages.
- Use semantic colour tokens (`bg-surface`, `text-fg-muted`, `text-primary`…), never raw colours, so dark mode keeps working.
- Each new route needs `allow(perm)` on the server. Hiding a control in the UI is not enough.
- No new framework or library (ORM, state manager, i18n library, CSS-in-JS, sockets) without asking.
- SQL only inside `server/src/db/`. No foreign keys (restored backups may point at removed rows); never edit an applied migration.
- Errors only via `HttpError` / `found()`, never `res.status(4xx)` by hand. Repo sentinels `'duplicate'`, `'last'`, `'notEmpty'` → 409.
- Pages never redirect by role: a `NAV` entry's `perm` and `AppShell` do it.
- `lib/excel.ts` and `lib/qr.ts` only through a dynamic `import()` (ExcelJS is ~1 MB).
- When a change adds a file, a page or a rule, update `docs/structure.md` (files) or `docs/behaviour.md` (rules, page behaviour), and the skill involved (page files: the `ui` skill's "Page files"), in the same commit.
