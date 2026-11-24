import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

function safeRelativePath(value) {
  return typeof value === "string"
    && value.length > 0
    && !path.isAbsolute(value)
    && value.split(/[\\/]/).every((part) => part && part !== "." && part !== "..");
}

function readJson(file, fallback) {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch (error) {
    if (error.code === "ENOENT") return fallback;
    throw error;
  }
}

export function applyModPatches(source, patches, modId, asset) {
  let output = source;
  for (const [index, patch] of patches.entries()) {
    if (patch.asset !== asset) continue;
    if (typeof patch.find !== "string" || !patch.find.length || typeof patch.replace !== "string") {
      throw new Error(`${modId} patch ${index + 1} for ${asset} needs non-empty find and string replace values.`);
    }
    const expected = patch.expected ?? 1;
    if (!Number.isInteger(expected) || expected < 1) {
      throw new Error(`${modId} patch ${index + 1} for ${asset} has an invalid expected match count.`);
    }
    const actual = output.split(patch.find).length - 1;
    if (actual !== expected) {
      throw new Error(`${modId} patch ${index + 1} for ${asset} expected ${expected} match(es), found ${actual}. The client changed or another mod conflicts.`);
    }
    output = output.split(patch.find).join(patch.replace);
  }
  return output;
}

export function composeModOverlays(projectRoot = process.cwd()) {
  const assetsDir = path.join(projectRoot, "assets");
  const modsDir = path.join(projectRoot, "mods");
  const generatedDir = path.join(modsDir, "_generated");
  const generatedAssets = path.join(generatedDir, "assets");
  const config = readJson(path.join(modsDir, "enabled.json"), { enabled: [] });
  const enabled = Array.isArray(config.enabled)
    ? config.enabled.filter((id) => typeof id === "string" && /^[A-Za-z0-9][A-Za-z0-9_-]*$/.test(id))
    : [];
  const modConfigs = enabled.map((id) => {
    const manifest = readJson(path.join(modsDir, id, "mod.json"), {});
    const clientScripts = Array.isArray(manifest.clientScripts) ? manifest.clientScripts : [];
    const patches = Array.isArray(manifest.patches) ? manifest.patches : [];
    for (const script of clientScripts) {
      if (!safeRelativePath(script) || !script.endsWith(".js")) {
        throw new Error(`${id} has an invalid clientScripts path: ${script}`);
      }
      if (!fs.existsSync(path.join(modsDir, id, "src", script))) {
        throw new Error(`${id} client script is missing: src/${script}`);
      }
    }
    for (const patch of patches) {
      if (!safeRelativePath(patch.asset)) throw new Error(`${id} has an invalid patch asset path.`);
    }
    return { id, clientScripts, patches };
  });

  const patchedAssets = new Map();
  for (const { id, patches } of modConfigs) {
    for (const patch of patches) {
      if (patchedAssets.has(patch.asset)) continue;
      const base = path.join(assetsDir, patch.asset);
      if (!fs.existsSync(base) || !fs.statSync(base).isFile()) {
        throw new Error(`${id} patch target is missing from assets/: ${patch.asset}`);
      }
      patchedAssets.set(patch.asset, fs.readFileSync(base, "utf8"));
    }
    for (const asset of patchedAssets.keys()) {
      patchedAssets.set(asset, applyModPatches(patchedAssets.get(asset), patches, id, asset));
    }
  }

  fs.rmSync(generatedDir, { recursive: true, force: true });
  fs.mkdirSync(generatedAssets, { recursive: true });
  for (const [asset, content] of patchedAssets) {
    fs.writeFileSync(path.join(generatedAssets, asset), content);
  }

  const imports = ['import "/assets/client-entry-core.js";'];
  const builtScripts = [];
  for (const { id, clientScripts } of modConfigs) {
    for (const script of clientScripts) {
      const basename = path.basename(script);
      const outputName = `mod-${id}-${basename}`;
      fs.copyFileSync(path.join(modsDir, id, "src", script), path.join(generatedAssets, outputName));
      imports.push(`import "/assets/${outputName}";`);
      builtScripts.push(outputName);
    }
  }
  fs.writeFileSync(path.join(generatedAssets, "client-entry.js"), `${imports.join("\n")}\n`);
  const manifest = {
    enabled,
    patchedAssets: [...patchedAssets.keys()],
    clientScripts: builtScripts,
    generated: [...patchedAssets.keys(), ...builtScripts, "client-entry.js"],
  };
  fs.writeFileSync(path.join(generatedDir, "build-manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`);
  return manifest;
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  const result = composeModOverlays();
  console.log(`Composed ${result.patchedAssets.length} asset(s) and ${result.clientScripts.length} client mod script(s): ${result.enabled.join(", ") || "no mods enabled"}.`);
}