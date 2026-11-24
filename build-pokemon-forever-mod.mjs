import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

export function buildPokemonForeverMod(projectRoot = process.cwd()) {
  const modAssets = path.join(projectRoot, "mods", "pokemon-forever", "assets");
  const brandSource = path.join(projectRoot, "mods", "pokemon-forever", "src", "brand.js");
  const coreEntry = path.join(projectRoot, "assets", "client-entry-core.js");
  const manifestPath = path.join(projectRoot, "manifest.webmanifest");
  if (!fs.existsSync(brandSource) || !fs.existsSync(coreEntry)) {
    throw new Error("Build the stable client and keep the Pokemon Forever mod source in place first.");
  }

  fs.mkdirSync(modAssets, { recursive: true });
  for (const name of ["game.js", "rom-autoload.js", "client-entry.js", "brand.js"]) {
    fs.rmSync(path.join(modAssets, name), { force: true });
  }

  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  manifest.name = "Pokemon Forever";
  manifest.short_name = "Pokemon Forever";
  fs.writeFileSync(path.join(modAssets, "pokemon-forever.webmanifest"), `${JSON.stringify(manifest, null, 2)}\n`);
  return { files: ["pokemon-forever.webmanifest"], clientScripts: 1 };
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  const result = buildPokemonForeverMod();
  console.log(`Prepared Pokemon Forever mod (${result.files.length} asset and ${result.clientScripts} client script).`);
}