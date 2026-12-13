import crypto from "node:crypto";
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

function applyLiteralPatches(source, patches, modId, target, targetKey, targetKind) {
  let output = source;
  for (const [index, patch] of patches.entries()) {
    const matchesTarget = patch[targetKey] === target
      || (targetKey === "path" && Array.isArray(patch.paths) && patch.paths.includes(target));
    if (!matchesTarget) continue;
    if (typeof patch.find !== "string" || !patch.find.length || typeof patch.replace !== "string") {
      throw new Error(`${modId} patch ${index + 1} for ${targetKind} ${target} needs non-empty find and string replace values.`);
    }
    const expected = patch.expected ?? 1;
    if (!Number.isInteger(expected) || expected < 1) {
      throw new Error(`${modId} patch ${index + 1} for ${targetKind} ${target} has an invalid expected match count.`);
    }
    const actual = output.split(patch.find).length - 1;
    if (actual !== expected) {
      throw new Error(`${modId} patch ${index + 1} for ${targetKind} ${target} expected ${expected} match(es), found ${actual}. The upstream file changed or another mod conflicts.`);
    }
    output = output.split(patch.find).join(patch.replace);
  }
  return output;
}

export function applyModPatches(source, patches, modId, asset) {
  return applyLiteralPatches(source, patches, modId, asset, "asset", "client asset");
}

export function applyWikiPatches(source, patches, modId, wikiPath) {
  return applyLiteralPatches(source, patches, modId, wikiPath, "path", "wiki file");
}

export function composeModOverlays(projectRoot = process.cwd()) {
  const assetsDir = path.join(projectRoot, "assets");
  const clientSourceDir = path.join(projectRoot, "client-source", "assets");
  const wikiDir = path.join(projectRoot, "wiki");
  const modsDir = path.join(projectRoot, "mods");
  const generatedDir = path.join(modsDir, "_generated");
  const generatedAssets = path.join(generatedDir, "assets");
  const generatedWiki = path.join(generatedDir, "wiki");
  const config = readJson(path.join(modsDir, "enabled.json"), { enabled: [] });
  const clientAssetManifest = readJson(path.join(assetsDir, "client-assets.json"), { aliases: {} });
  const aliasSourceByName = new Map(Object.entries(clientAssetManifest.aliases ?? {})
    .map(([source, alias]) => [alias, source]));
  const candidateAssets = new Set([
    ...aliasSourceByName.keys(),
    ...fs.readdirSync(assetsDir).filter((name) => /\.(?:js|css)$/.test(name)),
  ]);
  const assetContents = new Map();
  function readClientAsset(asset) {
    if (assetContents.has(asset)) return assetContents.get(asset);
    const outputPath = path.join(assetsDir, asset);
    if (fs.existsSync(outputPath) && fs.statSync(outputPath).isFile()) {
      const content = fs.readFileSync(outputPath, "utf8");
      assetContents.set(asset, content);
      return content;
    }
    const source = aliasSourceByName.get(asset);
    const sourcePath = source === asset ? path.join(clientSourceDir, source) : null;
    if (sourcePath && fs.existsSync(sourcePath) && fs.statSync(sourcePath).isFile()) {
      const content = fs.readFileSync(sourcePath, "utf8");
      assetContents.set(asset, content);
      return content;
    }
    return null;
  }
  const enabled = Array.isArray(config.enabled)
    ? config.enabled.filter((id) => typeof id === "string" && /^[A-Za-z0-9][A-Za-z0-9_-]*$/.test(id))
    : [];
  const modConfigs = enabled.map((id) => {
    const manifest = readJson(path.join(modsDir, id, "mod.json"), {});
    const clientScripts = Array.isArray(manifest.clientScripts) ? manifest.clientScripts : [];
    const patches = Array.isArray(manifest.patches) ? manifest.patches : [];
    const wikiPatches = Array.isArray(manifest.wikiPatches) ? manifest.wikiPatches : [];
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
    for (const patch of wikiPatches) {
      const wikiPaths = Array.isArray(patch.paths) ? patch.paths : [patch.path];
      if (!wikiPaths.length || wikiPaths.some((wikiPath) => !safeRelativePath(wikiPath))) {
        throw new Error(`${id} has an invalid wiki patch path.`);
      }
    }
    return { id, clientScripts, patches, wikiPatches };
  });

  const patchedAssets = new Map();
  for (const { id, patches } of modConfigs) {
    for (const [index, patch] of patches.entries()) {
      if (typeof patch.find !== "string" || !patch.find.length || typeof patch.replace !== "string") {
        throw new Error(`${id} patch ${index + 1} for client asset ${patch.asset} needs non-empty find and string replace values.`);
      }
      const expected = patch.expected ?? 1;
      if (!Number.isInteger(expected) || expected < 1) {
        throw new Error(`${id} patch ${index + 1} for client asset ${patch.asset} has an invalid expected match count.`);
      }
      let target = patch.asset;
      let source = patchedAssets.get(target) ?? readClientAsset(target);
      const count = (content) => content === null ? 0 : content.split(patch.find).length - 1;
      if (count(source) !== expected) {
        const matches = [];
        for (const candidate of candidateAssets) {
          const content = patchedAssets.get(candidate) ?? readClientAsset(candidate);
          if (count(content) === expected) matches.push(candidate);
        }
        if (matches.length !== 1) {
          const detail = matches.length
            ? `The anchor is ambiguous across: ${matches.join(", ")}.`
            : `The anchor was not found in any current client asset (expected ${expected}, found ${count(source)} in the original target).`;
          if (source === null) {
            throw new Error(`${id} patch target is missing from assets/: ${patch.asset}. ${detail}`);
          }
          throw new Error(`${id} patch ${index + 1} for client asset ${patch.asset} could not be applied. ${detail}`);
        }
        [target] = matches;
        source = patchedAssets.get(target) ?? readClientAsset(target);
        console.warn(`[MOD PORT] ${id} patch ${index + 1}: ${patch.asset} -> ${target}`);
      }
      if (source === null) {
        throw new Error(`${id} patch target is missing from assets/: ${target}`);
      }
      patchedAssets.set(target, applyModPatches(
        source,
        [{ ...patch, asset: target }],
        id,
        target,
      ));
      assetContents.set(target, patchedAssets.get(target));
    }
  }

  const patchedWiki = new Map();
  for (const { id, wikiPatches } of modConfigs) {
    for (const patch of wikiPatches) {
      const wikiPaths = Array.isArray(patch.paths) ? patch.paths : [patch.path];
      for (const wikiPath of wikiPaths) {
        if (patchedWiki.has(wikiPath)) continue;
        const base = path.join(wikiDir, wikiPath);
        if (!fs.existsSync(base) || !fs.statSync(base).isFile()) {
          throw new Error(`${id} patch target is missing from wiki/: ${wikiPath}`);
        }
        patchedWiki.set(wikiPath, fs.readFileSync(base, "utf8"));
      }
    }
    for (const wikiPath of patchedWiki.keys()) {
      patchedWiki.set(wikiPath, applyWikiPatches(patchedWiki.get(wikiPath), wikiPatches, id, wikiPath));
    }
  }

  fs.rmSync(generatedDir, { recursive: true, force: true });
  fs.mkdirSync(generatedAssets, { recursive: true });
  fs.mkdirSync(generatedWiki, { recursive: true });
  for (const [asset, content] of patchedAssets) {
    fs.writeFileSync(path.join(generatedAssets, asset), content);
  }
  for (const [wikiPath, content] of patchedWiki) {
    const output = path.join(generatedWiki, wikiPath);
    fs.mkdirSync(path.dirname(output), { recursive: true });
    fs.writeFileSync(output, content);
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

  const hasher = crypto.createHash("sha256");
  const generatedFiles = fs.readdirSync(generatedAssets).filter((name) => name !== "server-url.js").sort();
  for (const name of generatedFiles) {
    const filePath = path.join(generatedAssets, name);
    if (fs.statSync(filePath).isFile()) {
      hasher.update(name).update("\0").update(fs.readFileSync(filePath));
    }
  }
  for (const extraRel of ["index.html", path.join("assets", "main.js"), path.join("assets", "game.js"), path.join("assets", "server-url.js")]) {
    const extraPath = path.join(projectRoot, extraRel);
    if (fs.existsSync(extraPath) && fs.statSync(extraPath).isFile()) {
      hasher.update(extraRel).update("\0").update(fs.readFileSync(extraPath));
    }
  }
  const clientHash = hasher.digest("hex").slice(0, 12);
  let baseVersion = "v2026.11.25.17";
  const serverUrlSrcPath = path.join(assetsDir, "server-url.js");
  const serverUrlBase = patchedAssets.get("server-url.js")
    ?? (fs.existsSync(serverUrlSrcPath) ? fs.readFileSync(serverUrlSrcPath, "utf8") : null);
  let buildVersion = `${baseVersion}+${clientHash.slice(0, 8)}`;
  if (serverUrlBase) {
    const verPairMatch = serverUrlBase.match(/([A-Za-z_$][\w$]*)=`(v\d+[^`]*)`,([A-Za-z_$][\w$]*)=`([a-f0-9]{8,})`/);
    if (verPairMatch) {
      baseVersion = verPairMatch[2].split("+")[0];
      buildVersion = `${baseVersion}+${clientHash.slice(0, 8)}`;
      const updatedServerUrl = serverUrlBase.replace(
        verPairMatch[0],
        `${verPairMatch[1]}=\`${buildVersion}\`,${verPairMatch[3]}=\`${clientHash}\``,
      );
      fs.writeFileSync(path.join(generatedAssets, "server-url.js"), updatedServerUrl);
      if (!patchedAssets.has("server-url.js")) patchedAssets.set("server-url.js", updatedServerUrl);
    }
  }

  const manifest = {
    enabled,
    patchedAssets: [...patchedAssets.keys()],
    patchedWiki: [...patchedWiki.keys()],
    clientScripts: builtScripts,
    generated: [...new Set([...patchedAssets.keys(), ...builtScripts, "client-entry.js"])],
    generatedWiki: [...patchedWiki.keys()],
    version: buildVersion,
    client: clientHash,
    builtAt: new Date().toISOString(),
  };
  fs.writeFileSync(path.join(generatedDir, "build-manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`);
  return manifest;
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  const result = composeModOverlays();
  console.log(`Composed ${result.patchedAssets.length} asset(s), ${result.patchedWiki.length} wiki file(s), and ${result.clientScripts.length} client mod script(s): ${result.enabled.join(", ") || "no mods enabled"}.`);
}