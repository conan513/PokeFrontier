#!/usr/bin/env node
// Auto-detects the online-count polling interval in the current client build.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)));
const gameJs = fs.readFileSync(path.join(root, "assets", "game.js"), "utf8");

// Pattern: <VAR>=18e4,<FN>=async ()=>{if(document.hidden)return;let e=await <fetchFn>();<counter>.setOnline(
// This is the online-count polling interval (default 180s → we change to 30s)
const intervalMatch = gameJs.match(
  /([A-Za-z_$][A-Za-z0-9_$]*)=18e4,([A-Za-z_$][A-Za-z0-9_$]*)=async\s*\(\)\s*=>\s*\{if\(document\.hidden\)/
);

if (!intervalMatch) {
  // Fallback: find any =18e4 followed by setInterval using that var + online fetch
  const fallback = gameJs.match(
    /([A-Za-z_$][A-Za-z0-9_$]*)=18e4[^;]*;setInterval\(\(\)=>void\s+[A-Za-z_$][A-Za-z0-9_$]*\(\),\1\)/
  );
  if (!fallback) {
    console.error(
      "Could not detect online-count polling interval variable in assets/game.js.\n" +
      "Search for a pattern like: VAR=18e4,...async()=>{if(document.hidden)..."
    );
    process.exit(1);
  }
  intervalMatch = fallback;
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
  ],
};

const outPath = path.join(root, "mods", "online-count-refresh", "mod.json");
fs.writeFileSync(outPath, JSON.stringify(manifest, null, 2));
console.log(`Written ${outPath} (interval var: ${intervalVar}=${intervalVar === "B5e" || intervalVar === "D6e" ? "18e4→30e3" : "18e4→30e3"})`);
