#!/usr/bin/env node
// Auto-detects the online-count polling interval in the current client build.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)));
const gameJs = fs.readFileSync(path.join(root, "assets", "game.js"), "utf8");
const statusBadgeJs = fs.readFileSync(path.join(root, "assets", "status-badge.js"), "utf8");

// Match the polling timer only when its hidden-tab callback updates the online counter.
// This is the online-count polling interval (default 180s → we change to 30s)
const intervalMatch = gameJs.match(
  /([A-Za-z_$][A-Za-z0-9_$]*)=18e4,([A-Za-z_$][A-Za-z0-9_$]*)=async\s*\(\)\s*=>\s*\{if\(document\.hidden\)[\s\S]{0,1000}?\.setOnline\(/
);

if (!intervalMatch) {
  console.error(
    "Could not detect online-count polling interval variable in assets/game.js.\n" +
    "Expected an 18e4 timer whose hidden-tab callback calls setOnline()."
  );
  process.exit(1);
}

const cacheMatch = statusBadgeJs.match(
  /var ([A-Za-z_$][A-Za-z0-9_$]*)=null,([A-Za-z_$][A-Za-z0-9_$]*)=3e5;async function [A-Za-z_$][A-Za-z0-9_$]*\(\)\{let [A-Za-z_$][A-Za-z0-9_$]*=await [A-Za-z_$][A-Za-z0-9_$]*\(\);if\(![A-Za-z_$][A-Za-z0-9_$]*\)return null;let [A-Za-z_$][A-Za-z0-9_$]*=[A-Za-z_$][A-Za-z0-9_$]*\.playing\?\?[A-Za-z_$][A-Za-z0-9_$]*\.online/
);
if (!cacheMatch) {
  console.error(
    "Could not detect the cached /api/stats interval in assets/status-badge.js.\n" +
    "Expected the stats getter to use a 3e5 cache TTL."
  );
  process.exit(1);
}

const intervalVar = intervalMatch[1];
console.log(`Detected online-count polling interval variable: ${intervalVar}`);

// Verify it appears exactly once
const findStr = `${intervalVar}=18e4`;
const occurrences = gameJs.split(findStr).length - 1;
if (occurrences !== 1) {
  console.error(
    `Expected 1 occurrence of "${findStr}" in assets/game.js, found ${occurrences}.`
  );
  process.exit(1);
}

const manifest = {
  patches: [
    {
      asset: "game.js",
      find: `${intervalVar}=18e4`,
      replace: `${intervalVar}=30e3`,
      expected: 1,
    },
    {
      asset: "status-badge.js",
      find: `${cacheMatch[1]}=null,${cacheMatch[2]}=3e5`,
      replace: `${cacheMatch[1]}=null,${cacheMatch[2]}=10e3`,
      expected: 1,
    },
  ],
};

const outPath = path.join(root, "mods", "online-count-refresh", "mod.json");
fs.writeFileSync(outPath, JSON.stringify(manifest, null, 2));
console.log(`Written ${outPath} (interval var: ${intervalVar}=${intervalVar === "B5e" || intervalVar === "D6e" ? "18e4→30e3" : "18e4→30e3"})`);
