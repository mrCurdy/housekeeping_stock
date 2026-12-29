# Fomka

A small tool for tracking daily housekeeping stock (linens, amenities, …) in a hotel. Consumption is partly derived from guest departures per room group, and stock can be counted per room on a phone. It is standalone (no integration with a hotel system) and protected by a 4-digit PIN: an **admin** PIN (everything: sets up items, groups, rooms, checklist tasks, PINs, QR code, Restore, and the daily stock figures), a **housekeeper** PIN (general cleanings and room counts) and a **reception** PIN (the checklist). The Stock page needs the daily stock permission (by default only the admin); the admin can change what housekeeper and reception may do under **Settings → Roles**. A QR code made by the admin opens today's room counting without a PIN.

| Layer   | Stack                                                                             |
| ------- | --------------------------------------------------------------------------------- |
| Client  | React 19, Vite, Tailwind CSS 4, React Router, lucide icons, ExcelJS (lazy-loaded) |
| Server  | Express 5, zod, helmet, pino, cookie sessions, express-rate-limit                 |
| Storage | SQLite (`data/stock.db`, better-sqlite3) behind a repository interface            |
| Shared  | `@app/shared`: types, zod schemas, the stock rules                                |
| Tooling | TypeScript, npm workspaces, Vitest, ESLint, Prettier, Docker                      |

Structure and conventions come from the full-stack boilerplate (`../boilerplate`, reference only), without sockets, user accounts or the Postgres/MySQL drivers.

## Quick start

Requires Node ≥ 22.12.

```bash
npm install
npm run dev        # client http://localhost:5173 · API http://localhost:3000
```

On the first start the PINs are admin **1234**, housekeeper **1111** and reception **0000** (or `ADMIN_PIN`/`HOUSEKEEPER_PIN`/`RECEPTION_PIN` from `.env`; the old `WORKER_PIN` still sets the housekeeper's). An upgraded install keeps its worker PIN as the housekeeper PIN, and reception gets the first free one of 0000/1111/2222… (logged); change them under **Settings**. A browser stays logged in until **Logout**, for up to a year.

Pages: `/stock` (departures, consumption/income/stock per day, overview), `/counter` (all rooms) and `/counter/<roomId>` (one room's counting list; bookmark it per floor), `/checklist` (daily tasks and shift notes), `/rooms` ("Room statuses", admin: one card per hotel room with each unit's status and a note; search, level filter and an attention sort), `/cleaning` (admin and housekeeper: every room as a tile with the days since its last general cleaning; tap to register one, a "Dirty first" sort), `/settings` (admin: PINs, the counting QR code, Excel/Backup/Restore, adding rooms and the room cards' units, statuses, types and cleaning thresholds).

| Command             | What it does                                                                                                                     |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `npm run dev`       | Server (tsx watch) + client (Vite) together                                                                                      |
| `npm run build`     | Bundle server (`server/dist`) and client (`client/dist`)                                                                         |
| `npm start`         | Run the built server in production mode (also serves the client build)                                                           |
| `npm test`          | Stock-rule tests, API tests, UI component tests                                                                                  |
| `npm run seed`      | Fill an empty database with demo hotel data (`-- --force` replaces existing data, saved to `data/backups/pre-seed-*.json` first) |
| `npm run typecheck` | `tsc --noEmit` in every workspace                                                                                                |
| `npm run lint`      | ESLint (`npm run format` for Prettier)                                                                                           |

Optional settings are in `.env.example` (copy to `.env`).

## Docker

```bash
docker compose up --build -d     # http://localhost:3000 (APP_PORT=8080 to change)
```

The data lives in the `app-data` volume. Set `ADMIN_PIN`/`HOUSEKEEPER_PIN`/`RECEPTION_PIN` in your shell or `.env` before the first start. To move existing data in, open the app as admin and use **Restore** with a backup file (or an old `data/db.json`).

### Deploying to a server

The `production` branch is the deployable one. On the server (Docker with the compose plugin):

```bash
git clone -b production <repo-url> fomka && cd fomka
cp .env.example .env   # set ADMIN_PIN, HOUSEKEEPER_PIN, RECEPTION_PIN (first start only), APP_PORT; HTTPS_ONLY=true behind TLS
./deploy.sh            # later updates: just ./deploy.sh again
```

`deploy.sh` fast-forwards to `origin/production`, copies the database to `backups/stock-<time>.db` (newest 10 kept; also when the app is stopped or crash-looping, skipped only while there is no database yet, and a failed copy stops the deploy), rebuilds the image, restarts and waits for the health check; if the new version isn't healthy it starts the previous image again. `--no-pull` deploys the checkout as it is. Behind a reverse proxy on the same host, set `APP_BIND=127.0.0.1` and `HTTPS_ONLY=true`. With Nginx Proxy Manager in Docker, also set `COMPOSE_FILE=docker-compose.yml:docker-compose.npm.yml` (joins NPM's network `NPM_NETWORK`, default `npm_default`) and point the NPM proxy host at `fomka-app`, port `3000`: NPM can't reach a port bound to `127.0.0.1` or `172.17.0.1` from its own network.

**Warning:** the overlay does not close `:3000`. Without `APP_BIND=127.0.0.1` other machines on the LAN reach the app directly, and there it still trusts `X-Forwarded-For`, so the wrong-PIN limit can be dodged with made-up addresses. Set it once no printed QR code or bookmark uses `http://<server>:3000` (NPM is not affected: it connects over the Docker network).

**Behind a proxy**, the server must know how many there are (`TRUST_PROXY_HOPS`, default `0`), because the limit of 10 wrong PINs is per client address. `docker-compose.npm.yml` sets `1`. With any other reverse proxy, set `TRUST_PROXY_HOPS=1` in `.env`, or the whole hotel shares one limit. Without a proxy leave it unset: a client could otherwise dodge the limit with a made-up `X-Forwarded-For` header.

**Compression** is done by the proxy, not the app. In Nginx Proxy Manager: proxy host → Advanced, add

```nginx
gzip on;
gzip_types application/json text/css application/javascript image/svg+xml;
gzip_min_length 1024;
```

then check in the browser's Network tab that `/api/data` has `content-encoding: gzip`.

## Data and backups

- `data/stock.db` (SQLite, `SQLITE_PATH`) holds everything. PINs and sessions are stored there too, but never in backups.
- An old `data/db.json` from before the switch is imported automatically on the first start and renamed `db.json.imported`.
- Before the first change of each day the server writes a JSON snapshot (backup format) to `data/backups/db-YYYY-MM-DD.json` (kept for `BACKUP_DAYS`, default 30). Before a Restore it saves the data being replaced to `data/backups/pre-restore-<date>-<time>.json`, kept just as long.
- In **Settings** (admin only) → "Data and backups": **Backup** downloads the data as JSON. **Restore** replaces all data with a backup file (old-format backups work too). **Excel** downloads the day-by-day stock history of the selectable days, plus a "Cleanings" sheet (each room's last general cleaning, days ago, who and the earlier kept dates).
- Stock data older than 30 days is removed; counts carry the totals over, so no figure changes. Older history remains only in the daily backups (`BACKUP_DAYS`): keep a monthly Excel/Backup download if you need longer history.

## Adding a feature

Same order as in the boilerplate:

1. Types and zod schemas in `shared/src/`.
2. A repository method in `server/src/db/types.ts`, implemented in `server/src/db/sqlite/index.ts` (see the `sqlite-db` skill).
3. A route in `server/src/routes/`, mounted in `server/src/app.ts`, guarded with `allow(perm)` (see the `auth` skill).
4. A page in `client/src/pages/`, a route in `client/src/App.tsx`, an entry in `NAV` (`client/src/components/layout/AppShell.tsx`).
5. All UI text in en/et/ru (the `i18n` skill), tests in `server/tests/`.

To switch storage later (e.g. Postgres), implement the `Db` interface in `server/src/db/<driver>/`, add a `case` in `db/index.ts` and extend `DB_DRIVER` in `config.ts`. Routes don't change.
