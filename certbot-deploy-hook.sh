#!/usr/bin/env bash
set -euo pipefail

EXPECTED_LINEAGE="/etc/letsencrypt/live/91.146.159.189"
if [[ "${RENEWED_LINEAGE:-}" != "$EXPECTED_LINEAGE" ]]; then
  exit 0
fi

SCRIPT_PATH="$(readlink -f -- "${BASH_SOURCE[0]}")"
APP_DIR="$(dirname -- "$SCRIPT_PATH")"
APP_USER="${POKEMON_APP_USER:-$(stat -c '%U' "$APP_DIR")}"

if [[ -z "$APP_USER" || "$APP_USER" == "root" ]]; then
  echo "Cannot determine a non-root app user for $APP_DIR" >&2
  exit 1
fi

echo "Restarting pokem.onl after TLS certificate renewal as $APP_USER"
runuser -u "$APP_USER" -- bash "$APP_DIR/stop-server.sh"
runuser -u "$APP_USER" -- bash "$APP_DIR/start-server.sh"