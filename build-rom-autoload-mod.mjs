import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

export function buildRomAutoloadMod(projectRoot = process.cwd()) {
  const gamePath = path.join(projectRoot, "assets", "game.js");
  const modJsonPath = path.join(projectRoot, "mods", "rom-autoload", "mod.json");
  const modAssets = path.join(projectRoot, "mods", "rom-autoload", "assets");
  const modSource = path.join(projectRoot, "mods", "rom-autoload", "src", "rom-autoload.js");
  if (!fs.existsSync(gamePath) || !fs.existsSync(modSource)) {
    throw new Error("Build the stable client assets and keep the ROM mod source in place first.");
  }

  const game = fs.readFileSync(gamePath, "utf8");
  const missingMatch = game.match(/missing:([\w$]+)\.filter\(e=>!e\.games\.some\(e=>t\.has\(e\)\)\)/);
  const fullMatch = game.match(/missing:async\(\)=>\{let e=await [\w$]+\(\);return ([\w$]+)\.filter\(t=>!t\.games\.some/);
  const crashMatch = game.match(/!\w+\.missing\.length&&!\w+\.unparsed\.some\(i\)&&!\[\.\.\.t\.keys\(\)\]\.some\(i\)&&a\(\)\};([\w$]+)&&\(/);

  if (missingMatch && fullMatch && crashMatch) {
    const missingVar = missingMatch[1];
    const fullVar = fullMatch[1];
    const crashVar = crashMatch[1];

    const manifest = {
      clientScripts: ["rom-autoload.js"],
      patches: [
        {
          asset: "game.js",
          find: `missing:${missingVar}.filter(e=>!e.games.some(e=>t.has(e)))`,
          replace: `missing:${fullVar}.filter(e=>!e.games.some(e=>t.has(e)))`,
          expected: 1,
        },
        {
          asset: "game.js",
          find: "!e.missing.length&&!e.unparsed.some(i)&&![...t.keys()].some(i)&&a()",
          replace: "!e.missing.length&&!e.unparsed.some(i)&&![...t.keys()].some(i)&&(!window.__pmpRomAutoloadRequired||window.__pmpRomAutoloadDone)&&a()",
          expected: 1,
        },
        {
          asset: "game.js",
          find: `};${crashVar}&&(`,
          replace: `};window.addEventListener("pmp-rom-autoload-done",f);${crashVar}&&(`,
          expected: 1,
        },
      ],
    };

    fs.writeFileSync(modJsonPath, JSON.stringify(manifest, null, 2) + "\n", "utf8");
  } else if (!fs.existsSync(modJsonPath)) {
    throw new Error("Could not detect rom-autoload minified anchors in assets/game.js");
  }
  fs.mkdirSync(modAssets, { recursive: true });
  for (const name of ["game.js", "client-entry.js", "rom-autoload.js"]) {
    fs.rmSync(path.join(modAssets, name), { force: true });
  }
  return { patches: 3, clientScripts: 1 };
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  const result = buildRomAutoloadMod();
  console.log(`Prepared ROM autoload mod (${result.patches} game patch, ${result.clientScripts} client script).`);
}
