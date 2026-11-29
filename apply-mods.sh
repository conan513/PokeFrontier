#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "${BASH_SOURCE[0]}")"

echo "=== 1. Tiszta kliens aliasok visszaállítása helyi forrásból ==="
node build-client-assets.mjs

echo "=== 2. Modok újraépítése és alkalmazása ==="
node build-rom-autoload-mod.mjs
node build-pokemon-forever-mod.mjs
node build-legacy-client-features-mod.mjs
node build-online-count-refresh-mod.mjs
node build-kanto-start-mod.mjs
node build-mod-overlays.mjs

echo "=== 3. Ellenőrző tesztek futtatása ==="
npm run test:client-assets
npm run test:wild-sync-disabled
npm run test:hu-locale

echo "=== Modok sikeresen alkalmazva! ==="
