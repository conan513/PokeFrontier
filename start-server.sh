#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$ROOT_DIR"

PID_FILE="$ROOT_DIR/server.pid"
LOG_FILE="$ROOT_DIR/server.log"

if [[ -f "$PID_FILE" ]]; then
  OLD_PID="$(cat "$PID_FILE" 2>/dev/null || true)"
  if [[ -n "$OLD_PID" ]] && kill -0 "$OLD_PID" 2>/dev/null; then
    echo "A szerver már fut (PID: $OLD_PID)."
    exit 0
  fi
  rm -f "$PID_FILE"
fi

export PORT="${PORT:-8090}"
export HOST="${HOST:-0.0.0.0}"
export ROM_SOURCE_ALLOW_REMOTE="${ROM_SOURCE_ALLOW_REMOTE:-1}"

if [[ -z "${TLS_CERT:-}" && -r "/etc/letsencrypt/live/91.146.159.189/fullchain.pem" ]]; then
  export TLS_CERT="/etc/letsencrypt/live/91.146.159.189/fullchain.pem"
fi
if [[ -z "${TLS_KEY:-}" && -r "/etc/letsencrypt/live/91.146.159.189/privkey.pem" ]]; then
  export TLS_KEY="/etc/letsencrypt/live/91.146.159.189/privkey.pem"
fi

nohup node "$ROOT_DIR/server.js" >>"$LOG_FILE" 2>&1 </dev/null &
SERVER_PID=$!
disown "$SERVER_PID" 2>/dev/null || true
echo "$SERVER_PID" > "$PID_FILE"

sleep 1
if ! kill -0 "$SERVER_PID" 2>/dev/null; then
  echo "Hiba: a szerver indítás után leállt. Utolsó log sorok:"
  tail -n 20 "$LOG_FILE" || true
  rm -f "$PID_FILE"
  exit 1
fi

echo "Szerver elindítva a háttérben (PID: $SERVER_PID, $HOST:$PORT)."
echo "Log: $LOG_FILE"
