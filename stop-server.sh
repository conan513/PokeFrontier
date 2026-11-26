#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$ROOT_DIR"

PID_FILE="$ROOT_DIR/server.pid"

if [[ ! -f "$PID_FILE" ]]; then
  echo "Nem található server.pid — a szerver valószínűleg nem fut."
  exit 0
fi

SERVER_PID="$(cat "$PID_FILE" 2>/dev/null || true)"
if [[ -z "$SERVER_PID" ]] || ! kill -0 "$SERVER_PID" 2>/dev/null; then
  echo "A szerver már nem fut (elavult PID: ${SERVER_PID:-üres})."
  rm -f "$PID_FILE"
  exit 0
fi

echo "Szerver leállítása (PID: $SERVER_PID)..."
kill -TERM "$SERVER_PID"

for _ in {1..20}; do
  if ! kill -0 "$SERVER_PID" 2>/dev/null; then
    rm -f "$PID_FILE"
    echo "Szerver sikeresen leállítva."
    exit 0
  fi
  sleep 0.5
done

echo "Nem állt le időben, kényszerített leállítás (SIGKILL)..."
kill -KILL "$SERVER_PID" 2>/dev/null || true
rm -f "$PID_FILE"
echo "Szerver leállítva."
