#!/usr/bin/env bash
set -euo pipefail

if [[ "$EUID" -ne 0 ]]; then
  echo "Run this script with sudo: sudo $0" >&2
  exit 1
fi

if ! command -v certbot >/dev/null 2>&1; then
  echo "Certbot is not installed or is not on PATH." >&2
  exit 1
fi

SCRIPT_PATH="$(readlink -f -- "${BASH_SOURCE[0]}")"
APP_DIR="$(dirname -- "$SCRIPT_PATH")"
HOOK_SOURCE="$APP_DIR/certbot-deploy-hook.sh"
HOOK_DIR="/etc/letsencrypt/renewal-hooks/deploy"
HOOK_PATH="$HOOK_DIR/pokem-onl-restart.sh"

if [[ ! -f "$HOOK_SOURCE" ]]; then
  echo "Missing deploy hook: $HOOK_SOURCE" >&2
  exit 1
fi

install -d -m 755 "$HOOK_DIR"
chmod 755 "$HOOK_SOURCE"
ln -sfn "$HOOK_SOURCE" "$HOOK_PATH"
echo "Installed Certbot deploy hook: $HOOK_PATH"

if systemctl list-unit-files certbot.timer --no-legend 2>/dev/null | grep -q '^certbot.timer'; then
  systemctl enable --now certbot.timer
  echo "Enabled certbot.timer"
else
  echo "No certbot.timer unit found; keep the existing Certbot renewal schedule enabled."
fi