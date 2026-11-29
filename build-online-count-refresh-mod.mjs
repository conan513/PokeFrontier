import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

export function buildOnlineCountRefreshMod(projectRoot = process.cwd()) {
  const gamePath = path.join(projectRoot, "assets", "game.js");
  const manifestPath = path.join(projectRoot, "mods", "online-count-refresh", "mod.json");
  const game = fs.readFileSync(gamePath, "utf8");
  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  const intervalMatch = game.match(/setInterval\(\(\)=>void ([\w$]+)\(\),([\w$]+)\),document\.addEventListener\(`visibilitychange`,\(\)=>void \1\(\)\),\1\(\);/);
  if (!intervalMatch) {
    throw new Error("Could not find the online-count polling interval in assets/game.js");
  }

  const callback = intervalMatch[1];
  const interval = intervalMatch[2];
  const source = intervalMatch[0];
  const patch = manifest.patches.find((entry) => entry.asset === "game.js");
  if (!patch) throw new Error("online-count-refresh is missing its polling interval patch");

  patch.find = source;
  patch.replace = source.replace(`${callback}(),${interval}),document`, `${callback}(),30e3),document`);
  if (patch.find === patch.replace) {
    throw new Error("Could not update the online-count polling interval patch");
  }

  fs.writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
  return { callback, interval };
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  const result = buildOnlineCountRefreshMod();
  console.log(`Prepared online-count refresh patch (${result.callback}, ${result.interval} -> 30e3).`);
}
