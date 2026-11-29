#!/usr/bin/env node

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)));
const gameJs = fs.readFileSync(path.join(root, "assets", "game.js"), "utf8");
const identifier = "[A-Za-z_$][A-Za-z0-9_$]*";

const regionMatch = gameJs.match(new RegExp(
  `(${identifier})=(${identifier})\\.filter\\(e=>(${identifier})\\.some\\(t=>t\\.set===e\\.id\\)\\)`
));
const townMatch = gameJs.match(new RegExp(
  `let n=(${identifier})\\.filter\\(e=>e\\.set===t\\);return\\{pages:\\[j\\(\\x60opening\\.whichTown\\x60`
));
const branchMatch = gameJs.match(new RegExp(
  `\\]:(${identifier})\\.length<2\\?\\{pages:\\[r,j\\(\\x60opening\\.whereHeaded\\x60`
));
const regionPrompt = "`opening.whereHeadedRegions`,`And where are you headed? This balloon flies all over Kanto and Johto.`";

if (!regionMatch || !townMatch || !branchMatch || !gameJs.includes(regionPrompt)) {
  console.error("Could not detect the Kanto start selection code in assets/game.js.");
  process.exit(1);
}

const regionFilter = regionMatch[0];
const townFilter = townMatch[0].slice(0, townMatch[0].indexOf(";return"));
const regionBranch = branchMatch[1];
const whereHeaded = "`opening.whereHeaded`";
const manifest = {
  patches: [
    {
      asset: "game.js",
      find: regionFilter,
      replace: regionFilter.replace(
        `${regionMatch[1]}=${regionMatch[2]}.filter(e=>`,
        `${regionMatch[1]}=${regionMatch[2]}.filter(e=>e.id===` + "`kanto`" + "&&"
      ),
      expected: 1,
    },
    {
      asset: "game.js",
      find: townFilter,
      replace: townFilter.replace(
        ".filter(e=>e.set===t)",
        ".filter(e=>e.set===t&&e.town===`Pallet Town`)"
      ),
      expected: 1,
    },
    {
      asset: "game.js",
      find: `]:${regionBranch}.length<2?{pages:[r,j(${whereHeaded}`,
      replace: `]:${regionBranch}.length<1?{pages:[r,j(${whereHeaded}`,
      expected: 1,
    },
    {
      asset: "game.js",
      find: regionPrompt,
      replace: "`opening.whereHeadedRegions`,`Which region would you like to start in?`",
      expected: 1,
    },
  ],
};

const outPath = path.join(root, "mods", "kanto-start", "mod.json");
fs.writeFileSync(outPath, `${JSON.stringify(manifest, null, 2)}\n`);
console.log(`Prepared Kanto start mod using ${regionMatch[1]} and ${townMatch[1]}.`);