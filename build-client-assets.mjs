import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

function withoutHash(filename) {
  const extension = path.extname(filename);
  const stem = filename.slice(0, -extension.length);
  return `${stem.replace(/-[A-Za-z0-9_-]{8,12}$/, "")}${extension}`;
}

function isOpaqueHashFilename(filename) {
  const extension = path.extname(filename);
  const stem = filename.slice(0, -extension.length);
  if (withoutHash(filename) !== filename || /-\d+$/.test(stem)) return false;
  return /^[A-Za-z0-9_-]{8,12}$/.test(stem) && /[A-Z0-9_]/.test(stem);
}

function isHashedFilename(filename, knownSources, knownGenerated) {
  if (knownGenerated.has(filename)) return false;
  if (knownSources.has(filename)) return true;
  const numMatch = /-([A-Za-z0-9_-]{6,12})-\d+\.[^.]+$/.exec(filename);
  if (numMatch && /[A-Z0-9_]/.test(numMatch[1])) return true;
  if (/-\d+\.[^.]+$/.test(filename)) return false;
  const bareMatch = /^([A-Za-z0-9_-]{8,12})\.[^.]+$/.exec(filename);
  if (bareMatch && /[A-Z0-9_]/.test(bareMatch[1])) return true;
  const match = /-([A-Za-z0-9_-]{8,12})\.[^.]+$/.exec(filename);
  return Boolean(match && /[A-Z0-9_]/.test(match[1]));
}

function readJson(file, fallback) {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    return fallback;
  }
}

function inferModAssetAliases(projectRoot, files, sourceDir, occupied, used, aliases) {
  const enabled = readJson(path.join(projectRoot, "mods", "enabled.json"), { enabled: [] }).enabled;
  const targets = new Map();
  for (const id of Array.isArray(enabled) ? enabled : []) {
    const manifest = readJson(path.join(projectRoot, "mods", id, "mod.json"), {});
    for (const patch of Array.isArray(manifest.patches) ? manifest.patches : []) {
      if (typeof patch.asset !== "string" || !/\.(?:js|css)$/.test(patch.asset)
        || isOpaqueHashFilename(patch.asset)
        || typeof patch.find !== "string" || !patch.find) continue;
      const finds = targets.get(patch.asset) ?? new Set();
      finds.add(patch.find);
      targets.set(patch.asset, finds);
    }
  }

  const candidates = new Map([...targets.keys()].map((target) => [target, []]));
  for (const filename of files) {
    if (!/\.(?:js|css)$/.test(filename)) continue;
    const sourcePath = path.join(sourceDir, filename);
    if (!fs.existsSync(sourcePath)) continue;
    const source = fs.readFileSync(sourcePath, "utf8");
    for (const [target, finds] of targets) {
      const count = [...finds].filter((find) => source.includes(find)).length;
      if (count) candidates.get(target).push({ filename, count, total: finds.size });
    }
  }

  const proposals = [];
  for (const [target, matches] of candidates) {
    if (used.has(target) || occupied.has(target) || aliases[target]) continue;
    matches.sort((a, b) => b.count - a.count);
    const best = matches[0];
    const minCount = best && best.total >= 3 ? 3 : (matches.length === 1 ? 1 : best?.total ?? 1);
    const ratioOk = best ? best.count / best.total >= 0.35 : false;
    const dominantOk = best ? best.count >= 5 && best.count >= (matches[1]?.count ?? 0) * 3 : false;
    if (!best || best.count < minCount
      || (!ratioOk && !dominantOk)
      || matches[1]?.count === best.count) continue;
    proposals.push({ target, ...best });
  }

  proposals.sort((a, b) => b.count - a.count || a.target.localeCompare(b.target));
  const claimedSources = new Set(Object.keys(aliases));
  for (const { target, filename } of proposals) {
    if (claimedSources.has(filename) || used.has(target) || occupied.has(target)) continue;
    aliases[filename] = target;
    used.add(target);
    claimedSources.add(filename);
  }
}

function reserveAlias(filename, used, occupied, desired = null) {
  const base = desired ?? withoutHash(filename);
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

function inferViteGlobAndLocaleAliases(files, sourceDir, occupied, used, aliases) {
  const knownFiles = new Set(files);
  const globMappings = [];
  const localeMappings = [];

  for (const filename of files) {
    if (!filename.endsWith(".js")) continue;
    const sourcePath = path.join(sourceDir, filename);
    if (!fs.existsSync(sourcePath)) continue;
    const source = fs.readFileSync(sourcePath, "utf8");

    const varToAsset = new Map();
    for (const match of source.matchAll(/(?:^|[^A-Za-z0-9_$])([A-Za-z_$][\w$]*)=[`'"]\/assets\/([A-Za-z0-9_.-]+)[`'"]/g)) {
      if (knownFiles.has(match[2])) varToAsset.set(match[1], match[2]);
    }

    for (const objMatch of source.matchAll(/Object\.assign\(\{([^}]+)\}\)/g)) {
      const entries = [];
      for (const pair of objMatch[1].matchAll(/"([^"]+)":([A-Za-z_$][\w$]*)/g)) {
        const assetFile = varToAsset.get(pair[2]);
        if (assetFile) entries.push([pair[1], assetFile]);
      }
      if (!entries.length) continue;

      const isRegionGlob = entries.some(([key]) => key.includes("/content/regions/world-"));
      let regionIsSpec = false;
      if (isRegionGlob) {
        regionIsSpec = entries.every(([, assetFile]) => {
          try {
            const head = fs.readFileSync(path.join(sourceDir, assetFile), "utf8").slice(0, 512);
            return !/"h"\s*:/.test(head);
          } catch {
            return false;
          }
        });
      }

      const priority = entries[0][0].includes("/content/world/people/") ? 2 : (regionIsSpec ? 1 : 0);
      globMappings.push({ priority, regionIsSpec, entries });
    }

    for (const match of source.matchAll(/"\.\/locales\/([^"]+)\.json":\(\)=>[^:]*?import\([`'"]\.\/([A-Za-z0-9_.-]+\.js)[`'"]\)/g)) {
      const rel = match[1];
      const assetFile = match[2];
      if (!knownFiles.has(assetFile)) continue;
      const parts = rel.split("/");
      const lang = parts[parts.length - 1];
      const order = parts.length === 1 ? 0 : (parts[0] === "said" ? 1 : 2);
      localeMappings.push({ order, lang, assetFile });
    }
  }

  globMappings.sort((a, b) => a.priority - b.priority);
  for (const { regionIsSpec, entries } of globMappings) {
    for (const [globKey, assetFile] of entries) {
      if (aliases[assetFile]) continue;
      let desired = path.posix.basename(globKey);
      if (regionIsSpec && desired.endsWith(".json")) {
        desired = `${desired.slice(0, -5)}.spec.json`;
      }
      aliases[assetFile] = reserveAlias(assetFile, used, occupied, desired);
    }
  }

  localeMappings.sort((a, b) => a.order - b.order || a.lang.localeCompare(b.lang));
  for (const { lang, assetFile } of localeMappings) {
    if (aliases[assetFile]) continue;
    aliases[assetFile] = reserveAlias(assetFile, used, occupied, `${lang}.js`);
  }
}

function inferSemanticOpaqueAliases(files, sourceDir, occupied, used, aliases) {
  const knownFiles = new Set(files);
  const cssRules = [
    ["main.css", (c) => c.includes(":root{--lightningcss-light:")],
    ["landing.css", (c) => c.includes("#landing{--gutter:")],
    ["gems.css", (c) => c.includes(".gem-emerald{")],
    ["events.css", (c) => c.includes(".evp{--evp-gold:")],
    ["tickets.css", (c) => c.includes(".window[data-win=tickets]")],
    ["authoredworld.css", (c) => c.includes(".staff-tag[data-st=")],
    ["pagepanel.css", (c) => c.includes("#pagepanel{")],
    ["cinecam.css", (c) => c.includes("#cinecam{")],
    ["cosmetics-editor.css", (c) => c.includes("#cosed{")],
  ];
  const jsRules = [
    ["server-regions.js", (c) => c.includes("https://world-na.pokem.onl") && c.includes("line-ping")],
    ["dsflora.js", (c) => c.includes("float litId = seasonHash(floor(vLitRoot.xz * 0.5));")],
    ["transit-world.js", (c) => c.includes("id:`goldenrod-station`") && c.includes("seagallop")],
    ["aspect.js", (c) => c.includes("`pmp.settings`") && c.includes("`aspect-frame`")],
    ["account-link.js", (c) => c.includes("openAccountLink") && c.includes("`reset`") && c.includes("`verify`")],
    ["landing.js", (c) => c.length < 256 && /as landed\b/.test(c) && /as showLanding\b/.test(c)],
    ["ui-reexport.js", (c) => c.length < 256 && /as UI\}from/.test(c)],
    ["editor-entry.js", (c) => c.length < 256 && /as Editor\}from/.test(c)],
    ["authored-spec.js", (c) => c.length < 256 && /as authoredSpec\}from/.test(c)],
    ["transit-default.js", (c) => c.length < 256 && /as default\}from/.test(c)],
    ["escape-html.js", (c) => c.length < 256 && c.includes("charCodeAt(0)") && c.includes("&#")],
    ["storage.js", (c) => c.length < 4096 && c.includes("backing(){") && c.includes("mem=new Map")],
    ["uitext.js", (c) => c.length < 8192 && c.includes("uitext.menu") && c.includes("uitext.orders")],
    ["changelog-gem.js", (c) => c.length < 4096 && c.includes("gem-emerald")],
    ["weather-lighting.js", (c) => c.length < 30000 && c.includes("`sun`") && c.includes("`haze`") && c.includes("`wood`")],
    ["motion.js", (c) => c.includes("Lenis") && c.includes("spring") && c.includes("stagger")],
    ["pagepanel.js", (c) => c.includes("`pagepanel`") && c.includes("`data-in`")],
    ["cosmetics.js", (c) => c.includes("`appearance.own`") && c.includes("`appearance.bald`")],
    ["three.js", (c) => c.length > 400000 && c.includes("`srgb-linear`")],
    ["hat-layer.js", (c) => c.length < 4096 && c.includes(".hats??[]")],
    ["editor-tools.js", (c) => c.includes("`spawns`") && c.includes("`altars`")],
    ["editor.js", (c) => c.length > 100000 && /export\{[\w$]+ as \w+,[\w$]+ as \w+,[\w$]+ as \w+\};?$/.test(c) && c.includes("`home`")],
    ["motion-kit.js", (c) => c.includes("\"cflag\"") && c.includes("`pose.stand`")],
    ["comlink.js", (c) => c.length < 20000 && c.includes("Symbol(`Comlink.proxy`)")],
    ["libarchive-worker.js", (c) => c.includes("Symbol(\"Comlink.proxy\")") && c.includes("writeArchive(")],
    ["clip-encode.js", (c) => c.includes("evenRecorder") && c.includes("iec61966-2-1")],
    ["cinecam.js", (c) => c.includes("`pmp.cinecam`") && c.includes("`cinecam`")],
    ["cosmetics-editor.js", (c) => c.includes("CosmeticsEditor")],
    ["staff-ui.js", (c) => c.includes("`reports`") && c.includes("\"bago\"")],
    ["webstore.js", (c) => c.length < 20000 && c.includes("`cosmetics`") && c.includes("\"content-type\"")],
    ["cosmetics-hair.js", (c) => c.length < 4096 && c.includes("hair|bob|pigtail")],
  ];

  for (const filename of files) {
    if (!isOpaqueHashFilename(filename)) continue;
    const sourcePath = path.join(sourceDir, filename);
    if (!fs.existsSync(sourcePath)) continue;

    if (filename.endsWith(".css")) {
      const css = fs.readFileSync(sourcePath, "utf8");
      if (!aliases[filename]) {
        const match = cssRules.find(([, test]) => test(css));
        if (match) aliases[filename] = reserveAlias(filename, used, occupied, match[0]);
      }
      for (const face of css.matchAll(/@font-face\{([^}]+)\}/g)) {
        const body = face[1];
        const family = body.match(/font-family:\s*(?:"([^"]+)"|'([^']+)'|([^;]+))/)?.slice(1).find(Boolean)?.trim();
        if (!family) continue;
        const slug = family.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
        const weightRaw = body.match(/font-weight:\s*([^;]+)/)?.[1]?.trim() ?? "400";
        const weight = weightRaw.replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "") || "400";
        for (const urlMatch of body.matchAll(/url\(\/assets\/([A-Za-z0-9_.-]+\.woff2?)\)/g)) {
          const fontFile = urlMatch[1];
          if (!knownFiles.has(fontFile) || aliases[fontFile] || !isOpaqueHashFilename(fontFile)) continue;
          const ext = path.extname(fontFile);
          aliases[fontFile] = reserveAlias(fontFile, used, occupied, `${slug}-${weight}${ext}`);
        }
      }
    } else if (filename.endsWith(".js") && !aliases[filename]) {
      const js = fs.readFileSync(sourcePath, "utf8");
      const match = jsRules.find(([, test]) => test(js));
      if (match) aliases[filename] = reserveAlias(filename, used, occupied, match[0]);
    } else if (filename.endsWith(".json") && !aliases[filename]) {
      const head = fs.readFileSync(sourcePath, "utf8").slice(0, 512);
      if (/"levels":\{"places":\[/.test(head)) {
        aliases[filename] = reserveAlias(filename, used, occupied, "world-levels.json");
      }
    }
  }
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
  const missingFiles = files.filter((name) => !fs.existsSync(path.join(sourceDir, name)));
  if (missingFiles.length) {
    throw new Error(`Missing client source assets: ${missingFiles.slice(0, 10).join(", ")}`);
  }
  if (!files.includes(input.entry)) {
    throw new Error("The client entry must be present in client-build.json and client-source/assets/");
  }

  const occupied = new Set(fs.readdirSync(assetsDir).filter((name) => !previousGenerated.has(name)));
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
    if (!files.includes(style) || aliases[style] || isOpaqueHashFilename(style)) continue;
    aliases[style] = reserveAlias(style, used, occupied);
  }
  inferModAssetAliases(projectRoot, files, sourceDir, occupied, used, aliases);
  inferViteGlobAndLocaleAliases(files, sourceDir, occupied, used, aliases);
  inferSemanticOpaqueAliases(files, sourceDir, occupied, used, aliases);
  for (const name of files) {
    if (!aliases[name]) aliases[name] = reserveAlias(name, used, occupied);
  }

  const replacementEntries = Object.entries(aliases).sort(([left], [right]) => right.length - left.length);
  const rewriteEntries = replacementEntries.filter(([source, alias]) => source !== alias);
  const rewritePattern = rewriteEntries.length
    ? new RegExp(rewriteEntries.map(([source]) => source.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|"))
    : null;
  const emitted = [];
  const stageDir = fs.mkdtempSync(path.join(assetsDir, ".client-assets-stage-"));
  try {
    for (const [source, alias] of replacementEntries) {
      const sourcePath = path.join(sourceDir, source);
      const outputPath = path.join(stageDir, alias);
      const destinationPath = path.join(assetsDir, alias);
      if (fs.existsSync(destinationPath) && !previousGenerated.has(alias)) {
        throw new Error(`Stable alias would overwrite an existing asset: ${alias}`);
      }
      emitted.push(alias);
      if (/\.(?:js|css|json)$/.test(source)) {
        const isCode = /\.(?:js|css)$/.test(source);
        if (!isCode && fs.statSync(sourcePath).size > 512 * 1024) {
          try {
            fs.linkSync(sourcePath, outputPath);
          } catch {
            fs.copyFileSync(sourcePath, outputPath);
          }
          continue;
        }
        let text = fs.readFileSync(sourcePath, "utf8");
        const needsRewrite = (isCode && rewriteEntries.length > 0)
          || (rewritePattern && rewritePattern.test(text));
        if (!needsRewrite) {
          try {
            fs.linkSync(sourcePath, outputPath);
          } catch {
            fs.copyFileSync(sourcePath, outputPath);
          }
          continue;
        }
        for (const [reference, target] of rewriteEntries) {
          text = text.replaceAll(reference, target);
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
    fs.writeFileSync(path.join(stageDir, "client-entry-core.js"), loader);
    fs.writeFileSync(path.join(stageDir, "client-entry.js"), 'import("/assets/client-entry-core.js");\n');

    const generated = [...emitted, "client-entry-core.js", "client-entry.js"];
    const stagedManifestPath = path.join(stageDir, "client-assets.json");
    fs.writeFileSync(stagedManifestPath, JSON.stringify({
      entry: aliases[input.entry],
      styles,
      aliases,
      generated,
    }, null, 2) + "\n");

    for (const name of generated) {
      fs.renameSync(path.join(stageDir, name), path.join(assetsDir, name));
    }
    const generatedSet = new Set(generated);
    for (const name of previousGenerated) {
      if (path.basename(name) === name && !generatedSet.has(name)) {
        fs.rmSync(path.join(assetsDir, name), { force: true });
      }
    }
    fs.renameSync(stagedManifestPath, outputManifestPath);
    return { entry: aliases[input.entry], styles, count: Object.keys(aliases).length };
  } finally {
    fs.rmSync(stageDir, { recursive: true, force: true });
  }
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  const result = buildClientAssets();
  console.log(`Built ${result.count} stable client assets; entry ${result.entry}`);
}