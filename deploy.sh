#!/usr/bin/env bash
# Deploy Fomka with Docker Compose. Run it on the server, inside the git checkout:
#
#   ./deploy.sh              # pull the latest commit, back up the database, rebuild, restart
#   ./deploy.sh --no-pull    # deploy the checkout as it is
#
# Steps: git pull (fast-forward only) -> copy of stock.db into ./backups/ -> build the image
# -> restart -> wait for the health check. If the new version doesn't become healthy, the
# previous image is started again.
#
# Settings come from .env next to this file (see .env.example), e.g.:
#   ADMIN_PIN=4821  HOUSEKEEPER_PIN=1357  RECEPTION_PIN=2468   (first start only; must differ)
#   APP_PORT=3000   APP_BIND=127.0.0.1 (behind a reverse proxy)   HTTPS_ONLY=true
# Script options (environment): DEPLOY_BRANCH (default: production), KEEP_BACKUPS (default: 10),
# HEALTH_TIMEOUT seconds (default: 90).
set -euo pipefail

cd "$(dirname "$0")"

BRANCH="${DEPLOY_BRANCH:-production}"
KEEP_BACKUPS="${KEEP_BACKUPS:-10}"
HEALTH_TIMEOUT="${HEALTH_TIMEOUT:-90}"
IMAGE=housekeeping-stock
PULL=1

for arg in "$@"; do
  case "$arg" in
    --no-pull) PULL=0 ;;
    -h | --help) sed -n '2,15p' "$0" | sed 's/^# \{0,1\}//'; exit 0 ;;
    *) echo "Unknown option: $arg (see --help)" >&2; exit 2 ;;
  esac
done

log() { printf '\033[1;34m==>\033[0m %s\n' "$*"; }
warn() { printf '\033[1;33mwarning:\033[0m %s\n' "$*" >&2; }
die() { printf '\033[1;31merror:\033[0m %s\n' "$*" >&2; exit 1; }

command -v docker >/dev/null || die "docker is not installed"
docker compose version >/dev/null 2>&1 || die "the docker compose plugin is not installed"
compose() { docker compose "$@"; }

# ---------- config ----------
if [[ ! -f .env ]]; then
  warn "no .env: using defaults (port 3000, PINs 1234/1111/0000 on the first start). See .env.example."
elif ! grep -Eq '^ADMIN_PIN=[0-9]{4}$' .env ||
  ! grep -Eq '^(HOUSEKEEPER|WORKER)_PIN=[0-9]{4}$' .env ||
  ! grep -Eq '^RECEPTION_PIN=[0-9]{4}$' .env; then
  warn "ADMIN_PIN/HOUSEKEEPER_PIN/RECEPTION_PIN not all set in .env: a new database starts with 1234/1111/0000 for the missing ones (change them in Settings)"
fi

# ---------- code ----------
if [[ $PULL == 1 ]]; then
  [[ -z "$(git status --porcelain --untracked-files=no)" ]] || die "uncommitted changes in the checkout (commit/stash them or use --no-pull)"
  log "Updating to origin/$BRANCH"
  git fetch --quiet origin "$BRANCH"
  git checkout --quiet "$BRANCH"
  git merge --ff-only --quiet "origin/$BRANCH"
fi
log "Deploying $(git rev-parse --short HEAD) ($(git log -1 --format=%s))"

# ---------- backup ----------
container_id() { compose ps -q app 2>/dev/null || true; }

had_previous=0
if docker image inspect "$IMAGE:latest" >/dev/null 2>&1; then
  had_previous=1
fi

# Runs in the app's image with the data volume mounted: SQLite online backup (safe while the app
# is writing), written to stdout. Exit 3 = there is no database yet.
backup_js="
  const fs = require('fs');
  if (!fs.existsSync(process.env.SQLITE_PATH)) process.exit(3);
  const Database = require('better-sqlite3');
  const db = new Database(process.env.SQLITE_PATH, { readonly: true, fileMustExist: true });
  const copy = '/tmp/predeploy.db';
  db.backup(copy).then(
    () => {
      db.close();
      fs.createReadStream(copy).on('end', () => fs.rmSync(copy)).pipe(process.stdout);
    },
    (e) => { console.error(e); process.exit(1); },
  );
"

mkdir -p backups
stamp="$(date +%Y-%m-%d_%H%M%S)"
partial="backups/.stock-$stamp.partial"
status=1
id="$(container_id)"
if [[ -n $id ]] && [[ "$(docker inspect -f '{{.State.Status}}' "$id")" == running ]]; then
  status=0
  compose exec -T app node -e "$backup_js" >"$partial" || status=$?
fi
if [[ $status != 0 && $status != 3 ]]; then
  # Stopped, restarting or never started: a one-off container of the current image.
  # Without an image, build it first so build output can't end up in the copy.
  [[ $had_previous == 1 ]] || compose build app
  status=0
  compose run --rm --no-deps -T app node -e "$backup_js" </dev/null >"$partial" || status=$?
fi

if [[ $status == 3 ]]; then
  rm -f "$partial"
  log "No database yet: nothing to back up"
elif [[ $status != 0 || ! -s $partial ]]; then
  rm -f "$partial"
  die "database backup failed; nothing was changed"
else
  mv "$partial" "backups/stock-$stamp.db"
  log "Database backed up to backups/stock-$stamp.db"
  # keep the newest $KEEP_BACKUPS
  ls -1t backups/stock-*.db 2>/dev/null | tail -n +"$((KEEP_BACKUPS + 1))" | xargs -r rm -f
fi

# ---------- build + restart ----------
if [[ $had_previous == 1 ]]; then
  docker tag "$IMAGE:latest" "$IMAGE:previous"
fi

log "Building the image"
compose build --pull app

log "Starting the new version"
compose up -d --remove-orphans

wait_healthy() {
  local waited=0 status
  while ((waited < HEALTH_TIMEOUT)); do
    status="$(docker inspect -f '{{.State.Health.Status}}' "$(container_id)" 2>/dev/null || echo starting)"
    [[ $status == healthy ]] && return 0
    sleep 3
    waited=$((waited + 3))
  done
  return 1
}

if wait_healthy; then
  docker image prune -f >/dev/null
  port="${APP_PORT:-$(grep -E '^APP_PORT=' .env 2>/dev/null | cut -d= -f2 || true)}"
  log "Deployed $(git rev-parse --short HEAD): http://localhost:${port:-3000}"
  exit 0
fi

warn "the new version did not become healthy within ${HEALTH_TIMEOUT}s. Last log lines:"
compose logs --tail=40 app >&2 || true
if [[ $had_previous == 1 ]]; then
  log "Rolling back to the previous image"
  docker tag "$IMAGE:previous" "$IMAGE:latest"
  compose up -d --no-build app
  wait_healthy && log "Previous version is running again" || warn "the previous version is not healthy either"
fi
die "deploy failed"
