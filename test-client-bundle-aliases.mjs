import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { buildClientAssets } from "./build-client-assets.mjs";
import { composeModOverlays } from "./build-mod-overlays.mjs";

const root = fs.mkdtempSync(path.join(os.tmpdir(), "pokefrontier-bundle-aliases-"));
try {
  const assets = path.join(root, "assets");
  const sourceAssets = path.join(root, "client-source", "assets");
  const modDir = path.join(root, "mods", "test-mod");
  fs.mkdirSync(sourceAssets, { recursive: true });
  fs.mkdirSync(modDir, { recursive: true });

  const sources = {
    "main-ABCDEFGH.js": 'import("./opaque-IJKLMNOP.js"); import("./left-QRSTUVWX.js"); import("./right-YZabcdef.js"); import("./longname-QRSTUVWXYZ12.js");',
    "opaque-IJKLMNOP.js": "const gameAnchorOne=`online channels`;const gameAnchorTwo=`world join ticket`;",
    "left-QRSTUVWX.js": "const ambiguousAnchor=`shared worker code`;",
    "right-YZabcdef.js": "const ambiguousAnchor=`shared worker code`;",
    "longname-QRSTUVWXYZ12.js": "export const longHashChunk = true;",
    "theme-ABCDEFGH.css": "#landing .splash{font-size:14px}",
  };
  for (const [filename, source] of Object.entries(sources)) {
    fs.writeFileSync(path.join(sourceAssets, filename), source);
  }
  fs.writeFileSync(path.join(root, "client-build.json"), JSON.stringify({
    entry: "main-ABCDEFGH.js",
    styles: ["theme-ABCDEFGH.css"],
    files: Object.keys(sources),
  }));

  buildClientAssets(root);
  const manifest = JSON.parse(fs.readFileSync(path.join(assets, "client-assets.json"), "utf8"));
  assert.equal(manifest.aliases["opaque-IJKLMNOP.js"], "opaque.js");
  assert.equal(manifest.aliases["left-QRSTUVWX.js"], "left.js");
  assert.equal(manifest.aliases["right-YZabcdef.js"], "right.js");
  assert.equal(manifest.aliases["longname-QRSTUVWXYZ12.js"], "longname.js");
  assert.equal(manifest.aliases["theme-ABCDEFGH.css"], "theme.css");
  assert.match(fs.readFileSync(path.join(assets, "main.js"), "utf8"), /import\("\.\/opaque\.js"\)/);
  assert.ok(!Object.values(manifest.aliases).includes("worker.js"), "Ambiguous chunk matches must not be assigned a mod alias");

  const updatedOpaque = "const gameAnchorOne=`online channels`;const gameAnchorTwo=`world join ticket`;const version=2;";
  const updatedMain = 'import("./opaque-ZYXWVUTS.js"); import("./left-QRSTUVWX.js"); import("./right-YZabcdef.js"); import("./longname-QRSTUVWXYZ12.js");';
  fs.writeFileSync(path.join(sourceAssets, "main-ABCDEFGH.js"), updatedMain);
  fs.writeFileSync(path.join(sourceAssets, "opaque-ZYXWVUTS.js"), updatedOpaque);
  const updatedFiles = Object.keys(sources).filter((filename) => filename !== "opaque-IJKLMNOP.js");
  updatedFiles.push("opaque-ZYXWVUTS.js");
  fs.writeFileSync(path.join(root, "client-build.json"), JSON.stringify({
    entry: "main-ABCDEFGH.js",
    styles: ["theme-ABCDEFGH.css"],
    files: updatedFiles,
  }));
  buildClientAssets(root);
  const updatedManifestText = fs.readFileSync(path.join(assets, "client-assets.json"), "utf8");
  const updatedManifest = JSON.parse(updatedManifestText);
  assert.equal(updatedManifest.aliases["opaque-ZYXWVUTS.js"], "opaque.js");
  assert.equal(fs.readFileSync(path.join(assets, "opaque.js"), "utf8"), updatedOpaque);

  const stableOpaque = fs.readFileSync(path.join(assets, "opaque.js"), "utf8");
  fs.writeFileSync(path.join(root, "client-build.json"), JSON.stringify({
    entry: "main-ABCDEFGH.js",
    styles: ["theme-ABCDEFGH.css"],
    files: [...updatedFiles, "missing-ABCDEFGH.js"],
  }));
  assert.throws(() => buildClientAssets(root), /Missing client source assets/);
  assert.equal(fs.readFileSync(path.join(assets, "opaque.js"), "utf8"), stableOpaque);
  assert.equal(fs.readFileSync(path.join(assets, "client-assets.json"), "utf8"), updatedManifestText);

  fs.writeFileSync(path.join(root, "mods", "enabled.json"), JSON.stringify({ enabled: ["test-mod"] }));
  const modManifestPath = path.join(modDir, "mod.json");
  fs.writeFileSync(modManifestPath, JSON.stringify({
    patches: [
      { asset: "old-game.js", find: "online channels", replace: "ported channels" },
      { asset: "landing.css", find: "#landing .splash{font-size:14px}", replace: "#landing .splash{font-size:12px}" },
    ],
  }));
  composeModOverlays(root);
  assert.match(fs.readFileSync(path.join(root, "mods", "_generated", "assets", "opaque.js"), "utf8"), /ported channels/);
  assert.equal(
    fs.readFileSync(path.join(root, "mods", "_generated", "assets", "theme.css"), "utf8"),
    "#landing .splash{font-size:12px}",
  );
  fs.writeFileSync(modManifestPath, JSON.stringify({
    patches: [{ asset: "unknown.js", find: "shared worker code", replace: "patched" }],
  }));
  assert.throws(() => composeModOverlays(root), /ambiguous across/);
} finally {
  fs.rmSync(root, { recursive: true, force: true });
}

console.log("Client bundle alias tests passed.");
