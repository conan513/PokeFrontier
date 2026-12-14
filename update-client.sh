#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "${BASH_SOURCE[0]}")"

echo "=== 1. Kliens assetek, modok és sprite csomagok frissítése ==="
npm run update:client

echo "=== 2. Ellenőrző tesztek futtatása ==="
npm run test:client-assets
npm run test:wild-sync-disabled
npm run test:hu-locale
npm run test:client-api
npm run test:world-edits-download

echo "=== Kliens frissítés sikeresen befejeződött! ==="
