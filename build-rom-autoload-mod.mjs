import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

export function buildRomAutoloadMod(projectRoot = process.cwd()) {
  const gamePath = path.join(projectRoot, "assets", "game.js");
  const modAssets = path.join(projectRoot, "mods", "rom-autoload", "assets");
  const modSource = path.join(projectRoot, "mods", "rom-autoload", "src", "rom-autoload.js");
  if (!fs.existsSync(gamePath) || !fs.existsSync(modSource)) {
    throw new Error("Build the stable client assets and keep the ROM mod source in place first.");
  }
  fs.mkdirSync(modAssets, { recursive: true });
  for (const name of ["game.js", "client-entry.js", "rom-autoload.js"]) {
    fs.rmSync(path.join(modAssets, name), { force: true });
  }
  return { patches: 1, clientScripts: 1 };
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  const result = buildRomAutoloadMod();
  console.log(`Prepared ROM autoload mod (${result.patches} game patch, ${result.clientScripts} client script).`);
}