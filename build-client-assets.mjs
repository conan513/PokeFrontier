import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

function withoutHash(filename) {
  const extension = path.extname(filename);
  const stem = filename.slice(0, -extension.length);
  return `${stem.replace(/-[A-Za-z0-9_-]{8}$/, "")}${extension}`;
}

function isHashedCollisionArtifact(filename) {
  const match = /-([A-Za-z0-9_]{6})-(\d)\.[^.]+$/.exec(filename);
  return Boolean(match && /[A-Z0-9_]/.test(match[1]));
}

function isHashedFilename(filename, knownSources, knownGenerated) {
  if (knownGenerated.has(filename)) return false;
  if (knownSources.has(filename)) return true;
  if (/-\d+\.[^.]+$/.test(filename)) return false;
  const match = /-([A-Za-z0-9_-]{8})\.[^.]+$/.exec(filename);
  return Boolean(match && /[A-Z0-9_]/.test(match[1]));
}

function readJson(file, fallback) {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    return fallback;
  }
}

function reserveAlias(filename, used, occupied) {
  const base = withoutHash(filename);
  const extension = path.extname(base);
  const stem = base.slice(0, -extension.length);
  let alias = base;
  let suffix = 2;
  while (used.has(alias) || occupied.has(alias)) {
    alias = `${stem}-${suffix++}${extension}`;
  }
  used.add(alias);
  return alias;
}

export function buildClientAssets(projectRoot = process.cwd()) {
  const assetsDir = path.join(projectRoot, "assets");
  const sourceDir = path.join(projectRoot, "client-source", "assets");
  const buildInputPath = path.join(projectRoot, "client-build.json");
  const outputManifestPath = path.join(assetsDir, "client-assets.json");
  const input = JSON.parse(fs.readFileSync(buildInputPath, "utf8"));
  const files = [...new Set(input.files)].filter((name) => path.basename(name) === name);
  const knownSources = new Set(files);
  const previous = readJson(outputManifestPath, { generated: [] });
  const previousGenerated = new Set(previous.generated ?? []);
  fs.mkdirSync(sourceDir, { recursive: true });
  fs.mkdirSync(assetsDir, { recursive: true });
  for (const name of fs.readdirSync(sourceDir)) {
    if (isHashedFilename(name, knownSources, previousGenerated)) continue;
    const sourcePath = path.join(sourceDir, name);
    const destination = path.join(assetsDir, name);
    if (fs.existsSync(destination)) continue;
    fs.renameSync(sourcePath, destination);
  }
  for (const name of fs.readdirSync(assetsDir)) {
    if (!isHashedFilename(name, knownSources, previousGenerated)) continue;
    const sourcePath = path.join(assetsDir, name);
    const destination = path.join(sourceDir, name);
    if (fs.existsSync(destination)) {
      if (!fs.statSync(sourcePath).isFile() || !fs.statSync(destination).isFile()
        || !fs.readFileSync(sourcePath).equals(fs.readFileSync(destination))) {
        throw new Error(`Conflicting source asset: ${name}`);
      }
      fs.rmSync(sourcePath);
    } else {
      fs.renameSync(sourcePath, destination);
    }
  }
  if (!files.includes(input.entry) || !fs.existsSync(path.join(sourceDir, input.entry))) {
    throw new Error("The client entry must be present in client-build.json and client-source/assets/");
  }

  const previousSources = new Set(Object.entries(previous.aliases ?? {})
    .filter(([source, alias]) => source === alias)
    .map(([, alias]) => alias));
  for (const name of previousGenerated) {
    if (path.basename(name) === name && !previousSources.has(name)) {
      fs.rmSync(path.join(assetsDir, name), { force: true });
    }
  }

  const occupied = new Set(fs.readdirSync(assetsDir));
  const used = new Set(["client-entry.js", "client-assets.json"]);
  const aliases = {};
  aliases[input.entry] = "main.js";
  used.add("main.js");

  const engineCandidates = files.filter((name) => name !== input.entry && withoutHash(name) === "main.js");
  if (engineCandidates.length === 1) {
    aliases[engineCandidates[0]] = "game.js";
    used.add("game.js");
  }

  for (const style of input.styles ?? []) {
    if (!files.includes(style) || aliases[style]) continue;
    aliases[style] = reserveAlias(style, used, occupied);
  }
  for (const name of files) {
    if (!aliases[name]) aliases[name] = reserveAlias(name, used, occupied);
  }

  const activeNames = new Set([...files, ...Object.values(aliases), ...previousSources]);
  for (const name of fs.readdirSync(assetsDir)) {
    if (isHashedCollisionArtifact(name) && !activeNames.has(name)) {
      fs.rmSync(path.join(assetsDir, name), { force: true });
    }
  }

  const replacementEntries = Object.entries(aliases).sort(([left], [right]) => right.length - left.length);
  for (const [source, alias] of replacementEntries) {
    if (source === alias) continue;
    const sourcePath = path.join(sourceDir, source);
    const outputPath = path.join(assetsDir, alias);
    if (fs.existsSync(outputPath) && !previousGenerated.has(alias)) {
      throw new Error(`Stable alias would overwrite an existing asset: ${alias}`);
    }
    if (/\.(?:js|css|json)$/.test(source)) {
      let text = fs.readFileSync(sourcePath, "utf8");
      const needsRewrite = /\.(?:js|css)$/.test(source)
        || replacementEntries.some(([reference, target]) => reference !== target && text.includes(reference));
      if (!needsRewrite) {
        try {
          fs.linkSync(sourcePath, outputPath);
        } catch {
          fs.copyFileSync(sourcePath, outputPath);
        }
        continue;
      }
      for (const [reference, target] of replacementEntries) {
        if (reference !== target) text = text.replaceAll(reference, target);
      }
      fs.writeFileSync(outputPath, text);
    } else {
      try {
        fs.linkSync(sourcePath, outputPath);
      } catch {
        fs.copyFileSync(sourcePath, outputPath);
      }
    }
  }

  const styles = [...new Set((input.styles ?? []).map((name) => aliases[name]).filter(Boolean))];
  const loader = [
    `for (const href of ${JSON.stringify(styles)}) {`,
    `  const link = document.createElement("link");`,
    `  link.rel = "stylesheet";`,
    `  link.href = "/assets/" + href;`,
    `  document.head.append(link);`,
    `}`,
    `import("/assets/${aliases[input.entry]}");`,
    "",
  ].join("\n");
  fs.writeFileSync(path.join(assetsDir, "client-entry-core.js"), loader);
  fs.writeFileSync(path.join(assetsDir, "client-entry.js"), 'import("/assets/client-entry-core.js");\n');

  const generated = [...replacementEntries.filter(([source, alias]) => source !== alias).map(([, alias]) => alias), "client-entry-core.js", "client-entry.js"];
  fs.writeFileSync(outputManifestPath, JSON.stringify({
    entry: aliases[input.entry],
    styles,
    aliases,
    generated,
  }, null, 2) + "\n");
  return { entry: aliases[input.entry], styles, count: Object.keys(aliases).length };
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  const result = buildClientAssets();
  console.log(`Built ${result.count} stable client assets; entry ${result.entry}`);
}