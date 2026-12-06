#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "${BASH_SOURCE[0]}")"

cleanup_maintenance_lock() {
  node maintenance.mjs auto-off || true
}
trap cleanup_maintenance_lock EXIT

echo "=== 0. Karbantartási oldal bekapcsolása frissítés idejére ==="
node maintenance.mjs auto-on "1/3 · Kliens aliasok visszaállítása helyi forrásból..." 15

echo "=== 1. Tiszta kliens aliasok visszaállítása helyi forrásból ==="
node build-client-assets.mjs

echo "=== 2. Modok újraépítése és alkalmazása ==="
node maintenance.mjs step "2/3 · Modok újraépítése és alkalmazása..." 55
node build-rom-autoload-mod.mjs
node build-pokemon-forever-mod.mjs
node build-legacy-client-features-mod.mjs
node build-online-count-refresh-mod.mjs
node build-kanto-start-mod.mjs
node build-mod-overlays.mjs

echo "=== 3. Ellenőrző tesztek futtatása ==="
node maintenance.mjs step "3/3 · Ellenőrző tesztek futtatása..." 85
npm run test:client-assets
npm run test:wild-sync-disabled
npm run test:hu-locale

echo "=== Modok sikeresen alkalmazva! ==="
