#!/usr/bin/env bash
# Isolated copy of Fomka for the user's manual testing: server :3100 + Vite :5174 against its own
# SQLite file in .manual-test/ (gitignored). Never touches data/, the user's :3000/:5173 or .env PINs.
#
#   session.sh start [--fresh] [--copy-dev] [--lan]
#     --fresh     drop the test DB and seed demo data again (after a migration or to reset)
#     --copy-dev  start from a copy of data/stock.db instead of the demo seed (implies --fresh)
#     --lan       also listen on the LAN so a phone can open it (prints the address)
#   session.sh status | stop | logs [server|client]
set -euo pipefail

REPO="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../.." && pwd)"
DIR="${MANUAL_DIR:-$REPO/.manual-test}"
API_PORT="${MANUAL_API_PORT:-3100}"
UI_PORT="${MANUAL_UI_PORT:-5174}"
DB="$DIR/stock.db"

running() { [[ -f "$DIR/$1.pid" ]] && kill -0 "$(cat "$DIR/$1.pid")" 2>/dev/null; }

stop_one() {
  if running "$1"; then
    kill -- "-$(cat "$DIR/$1.pid")" 2>/dev/null || kill "$(cat "$DIR/$1.pid")" 2>/dev/null || true
  fi
  rm -f "$DIR/$1.pid"
}

lan_ip() { hostname -I 2>/dev/null | awk '{print $1}'; }

status() {
  for p in server client; do
    if running "$p"; then echo "$p: running (pid $(cat "$DIR/$p.pid"))"; else echo "$p: stopped"; fi
  done
  curl -s "localhost:$API_PORT/api/health" && echo || echo "health: no answer on :$API_PORT"
  echo "UI: http://localhost:$UI_PORT   DB: $DB"
  [[ -f "$DIR/lan" ]] && echo "Phone: http://$(lan_ip):$UI_PORT"
  return 0
}

start() {
  local fresh=0 copy=0 lan=0
  for a in "$@"; do
    case "$a" in
      --fresh) fresh=1 ;;
      --copy-dev) copy=1; fresh=1 ;;
      --lan) lan=1 ;;
      *) echo "unknown option $a" >&2; exit 2 ;;
    esac
  done
  mkdir -p "$DIR"
  stop_one server; stop_one client
  if (( lan )); then touch "$DIR/lan"; else rm -f "$DIR/lan"; fi

  # Fixed first-start PINs for the test copy (the DB keeps its own once created).
  export NODE_ENV=development PORT="$API_PORT" CLIENT_URL="http://localhost:$UI_PORT" \
    SQLITE_PATH="$DB" JSON_DB_PATH="$DIR/none.json" BACKUP_DAYS=0 LOG_LEVEL=info \
    ADMIN_PIN=1234 HOUSEKEEPER_PIN=1111 RECEPTION_PIN=0000

  if (( fresh )); then rm -f "$DB" "$DB-wal" "$DB-shm"; rm -rf "$DIR/backups"; fi
  if [[ ! -f "$DB" ]]; then
    if (( copy )); then
      [[ -f "$REPO/data/stock.db" ]] || { echo "no data/stock.db to copy" >&2; exit 1; }
      (cd "$REPO/server" && node -e "
        const D = require('better-sqlite3');
        new D(process.argv[1], { readonly: true }).backup(process.argv[2])
          .then(() => console.log('Copied dev DB (its own PINs apply).'));" "$REPO/data/stock.db" "$DB")
    else
      (cd "$REPO/server" && npx tsx src/seed/index.ts) > "$DIR/seed.log" 2>&1 \
        || { cat "$DIR/seed.log" >&2; exit 1; }
      echo "Seeded demo data."
    fi
  fi

  local host=() ; (( lan )) && host=(--host 0.0.0.0)
  # setsid may fork, so $! isn't the group leader: the new session's shell writes its own pid
  # (= the process group id that `stop` kills) before exec'ing the server.
  launch() { # name dir cmd...
    local name=$1 dir=$2; shift 2
    (cd "$dir" && setsid bash -c 'echo $$ > "$0"; exec "$@"' "$DIR/$name.pid" "$@" \
      > "$DIR/$name.log" 2>&1 < /dev/null &)
  }
  launch server "$REPO/server" npx tsx watch --clear-screen=false src/index.ts
  VITE_API_TARGET="http://localhost:$API_PORT" \
    launch client "$REPO/client" npx vite --port "$UI_PORT" --strictPort "${host[@]}"

  for _ in $(seq 1 60); do
    if curl -sf "localhost:$API_PORT/api/health" > /dev/null && curl -sf "localhost:$UI_PORT" > /dev/null; then
      status; return 0
    fi
    sleep 0.5
  done
  echo "Did not come up in 30 s. Logs:" >&2
  tail -20 "$DIR/server.log" "$DIR/client.log" >&2
  exit 1
}

case "${1:-}" in
  start) shift; start "$@" ;;
  stop) stop_one server; stop_one client; echo "stopped" ;;
  status) status ;;
  logs) tail -50 "$DIR/${2:-server}.log" ;;
  *) sed -n '2,10p' "$0"; exit 2 ;;
esac
