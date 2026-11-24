import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const gateMissingSources = "missing:vp.filter(e=>!e.games.some(e=>t.has(e)))";
const allMissingSources = "missing:yp.filter(e=>!e.games.some(e=>t.has(e)))";

export function requireAllGameSources(source) {
  const count = source.split(gateMissingSources).length - 1;
  if (count !== 1) {
    throw new Error(`Expected one Gate missing-source expression, found ${count}.`);
  }
  return source.replace(gateMissingSources, allMissingSources);
}

export function buildRomAutoloadMod(projectRoot = process.cwd()) {
  const gamePath = path.join(projectRoot, "assets", "game.js");
  const modAssets = path.join(projectRoot, "mods", "rom-autoload", "assets");
  const modSource = path.join(projectRoot, "mods", "rom-autoload", "src", "rom-autoload.js");
  if (!fs.existsSync(gamePath) || !fs.existsSync(modSource)) {
    throw new Error("Build the stable client assets and keep the ROM mod source in place first.");
  }
  fs.mkdirSync(modAssets, { recursive: true });
  fs.writeFileSync(path.join(modAssets, "game.js"), requireAllGameSources(fs.readFileSync(gamePath, "utf8")));
  fs.writeFileSync(path.join(modAssets, "rom-autoload.js"), fs.readFileSync(modSource));
  fs.writeFileSync(path.join(modAssets, "client-entry.js"), [
    'import "/assets/client-entry-core.js";',
    'import "./rom-autoload.js";',
    "",
  ].join("\n"));
  return { files: ["client-entry.js", "game.js", "rom-autoload.js"] };
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  const result = buildRomAutoloadMod();
  console.log(`Built the ROM autoload mod overlay (${result.files.length} files).`);
}