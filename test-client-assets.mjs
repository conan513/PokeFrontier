import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { buildClientAssets } from "./build-client-assets.mjs";
import { requireAllGameSources } from "./build-rom-autoload-mod.mjs";
import { canAccessLocalRomSource } from "./server/local-rom-access.js";
import { resolveModOverride } from "./server/mods.js";

const root = fs.mkdtempSync(path.join(os.tmpdir(), "pokefrontier-client-assets-"));

try {
  const assets = path.join(root, "assets");
  const sourceAssets = path.join(root, "client-source", "assets");
  fs.mkdirSync(assets, { recursive: true });
  fs.mkdirSync(sourceAssets, { recursive: true });
  const sources = {
    "main-ABCDEFGH.js": 'import("./feature-IJKLMNOP.js"); import("./feature-QRSTUVWX.js");',
    "main-style-QRSTUVWX.css": 'body { background: url("./icon-YZabcdef.png"); }',
    "feature-IJKLMNOP.js": 'export const icon = "/assets/icon-YZabcdef.png";',
    "feature-QRSTUVWX.js": "export const second = true;",
    "icon-YZabcdef.png": "image-bytes",
  };
  for (const [name, content] of Object.entries(sources)) {
    fs.writeFileSync(path.join(sourceAssets, name), content);
  }
  fs.writeFileSync(path.join(assets, "legacy-unreferenced-a234567B.js"), "preserve me in source");
  fs.writeFileSync(path.join(assets, "cave-camp-cut.js"), "normal hyphenated filename");
  fs.writeFileSync(path.join(assets, "cave-celadon-grotto-2.js"), "collision alias");
  fs.writeFileSync(path.join(root, "client-build.json"), JSON.stringify({
    entry: "main-ABCDEFGH.js",
    styles: ["main-style-QRSTUVWX.css"],
    files: Object.keys(sources),
  }));

  const result = buildClientAssets(root);
  assert.equal(result.entry, "main.js");
  assert.match(fs.readFileSync(path.join(assets, "main.js"), "utf8"), /import\("\.\/feature\.js"\)/);
  assert.match(fs.readFileSync(path.join(assets, "main.js"), "utf8"), /import\("\.\/feature-2\.js"\)/);
  assert.ok(fs.existsSync(path.join(assets, "feature-2.js")));
  assert.match(fs.readFileSync(path.join(assets, "main-style.css"), "utf8"), /\.\/icon\.png/);
  assert.equal(fs.readFileSync(path.join(sourceAssets, "main-ABCDEFGH.js"), "utf8"), sources["main-ABCDEFGH.js"]);
  assert.equal(fs.readFileSync(path.join(sourceAssets, "legacy-unreferenced-a234567B.js"), "utf8"), "preserve me in source");
  assert.equal(fs.readFileSync(path.join(assets, "cave-camp-cut.js"), "utf8"), "normal hyphenated filename");
  assert.equal(fs.readFileSync(path.join(assets, "cave-celadon-grotto-2.js"), "utf8"), "collision alias");
  assert.equal(fs.readdirSync(assets).some((name) => {
    if (/-\d+\.[^.]+$/.test(name)) return false;
    const match = /-([A-Za-z0-9_-]{8})\.[^.]+$/.exec(name);
    return match && /[A-Z0-9_]/.test(match[1]);
  }), false);
  assert.match(fs.readFileSync(path.join(assets, "client-entry-core.js"), "utf8"), /main-style\.css/);
  assert.match(fs.readFileSync(path.join(assets, "client-entry.js"), "utf8"), /client-entry-core\.js/);
  assert.equal(requireAllGameSources("missing:vp.filter(e=>!e.games.some(e=>t.has(e)))"), "missing:yp.filter(e=>!e.games.some(e=>t.has(e)))");

  for (const id of ["mod-a", "mod-b"]) {
    const modAssets = path.join(root, "mods", id, "assets");
    fs.mkdirSync(modAssets, { recursive: true });
    fs.writeFileSync(path.join(modAssets, "main.js"), id);
  }
  const enabledPath = path.join(root, "mods", "enabled.json");
  fs.writeFileSync(enabledPath, JSON.stringify({ enabled: ["mod-a", "mod-b"] }));
  assert.equal(resolveModOverride("/assets/main.js", root), path.join(root, "mods", "mod-a", "assets", "main.js"));
  assert.equal(resolveModOverride("/assets/../../secret.js", root), null);
  assert.equal(resolveModOverride("/index.html", root), null);

  fs.writeFileSync(enabledPath, JSON.stringify({ enabled: ["mod-b"] }));
  assert.equal(resolveModOverride("/assets/main.js", root), path.join(root, "mods", "mod-b", "assets", "main.js"));
  const previousRemote = process.env.ROM_SOURCE_ALLOW_REMOTE;
  delete process.env.ROM_SOURCE_ALLOW_REMOTE;
  assert.equal(canAccessLocalRomSource({ socket: { remoteAddress: "::ffff:127.0.0.1" } }), true);
  assert.equal(canAccessLocalRomSource({ socket: { remoteAddress: "192.168.1.25" } }), false);
  process.env.ROM_SOURCE_ALLOW_REMOTE = "1";
  assert.equal(canAccessLocalRomSource({ socket: { remoteAddress: "192.168.1.25" } }), true);
  if (previousRemote === undefined) delete process.env.ROM_SOURCE_ALLOW_REMOTE;
  else process.env.ROM_SOURCE_ALLOW_REMOTE = previousRemote;
  console.log("Stable client aliases and mod overlays passed.");
} finally {
  fs.rmSync(root, { recursive: true, force: true });
}