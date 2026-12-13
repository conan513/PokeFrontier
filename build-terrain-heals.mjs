import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFile } from "node:child_process";
import { pathToFileURL } from "node:url";

const ALGO_VERSION = 3;
const DIRS = [[1, 0], [0, 1], [1, 1], [1, -1]];
const CARDINALS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

function fileSig(filePath) {
  return crypto.createHash("sha256").update(fs.readFileSync(filePath)).digest("hex");
}

function terrainBuilderExport(source) {
  const declaration = source.match(/function ([\w$]+)\(e,t,n=\[\],r=\[\],i,a\)\{let [\w$]+=[\w$]+\(e\),[\w$]+=[\w$]+\.size,[\w$]+=[\w$]+\+1,\{h:[\w$]+,lift:[\w$]+\}=/);
  if (!declaration) {
    throw new Error("Could not locate the client terrain builder in assets/names.js");
  }

  const localName = declaration[1];
  for (const match of source.matchAll(/export\{([^}]*)\}/g)) {
    for (const binding of match[1].split(",")) {
      const parts = binding.trim().split(/\s+as\s+/);
      if (parts[0] === localName) return parts[1] ?? localName;
    }
  }
  throw new Error(`Client terrain builder ${localName} is not exported from assets/names.js`);
}

async function loadTerrainBuilder(assetsDir) {
  const namesPath = path.join(assetsDir, "names.js");
  const source = fs.readFileSync(namesPath, "utf8");
  const exportName = terrainBuilderExport(source);
  const module = await import(pathToFileURL(namesPath).href);
  const builder = module[exportName];
  if (typeof builder !== "function") {
    throw new Error(`Client terrain builder export ${exportName} is not a function`);
  }
  return builder;
}

function buildPathCorridor(raw, n) {
  const mask = new Uint8Array(n * n);
  const maxCoord = n - 1;
  for (const p of raw.paths || []) {
    const pts = p.points || [];
    const r = Math.min(28, (p.width || 4) / 2 + 20);
    const ri = Math.ceil(r);
    for (let k = 0; k < pts.length - 1; k++) {
      const [x0, z0] = pts[k];
      const [x1, z1] = pts[k + 1];
      const len = Math.hypot(x1 - x0, z1 - z0);
      const steps = Math.max(1, Math.ceil(len / 2));
      for (let t = 0; t <= steps; t++) {
        const px = x0 + (x1 - x0) * t / steps;
        const pz = z0 + (z1 - z0) * t / steps;
        const xMin = Math.max(0, Math.floor(px - ri));
        const xMax = Math.min(maxCoord, Math.ceil(px + ri));
        const zMin = Math.max(0, Math.floor(pz - ri));
        const zMax = Math.min(maxCoord, Math.ceil(pz + ri));
        for (let z = zMin; z <= zMax; z++) {
          for (let x = xMin; x <= xMax; x++) mask[z * n + x] = 1;
        }
      }
    }
  }
  return mask;
}

function hasAnySharpRidge(h, hasBaked, pathCorridor, n, sea) {
  for (let z = 0; z < n; z++) {
    for (let x = 0; x < n; x++) {
      const idx = z * n + x;
      if (!hasBaked[idx]) continue;
      const v = h[idx];
      if (v !== v) continue;
      if (pathCorridor[idx]) {
        for (const [dx, dz] of DIRS) {
          let negOk = false;
          let posOk = false;
          for (let k = 1; k <= 8; k++) {
            const nx = x - dx * k;
            const nz = z - dz * k;
            if (nx < 0 || nx >= n || nz < 0 || nz >= n) break;
            const nv = h[nz * n + nx];
            const prev = h[(nz + dz) * n + (nx + dx)];
            if (prev - nv >= 3.0 && v - nv >= 3.5 && nv >= sea) {
              const nx2 = x - dx * (k + 2);
              const nz2 = z - dz * (k + 2);
              if (nx2 < 0 || nx2 >= n || nz2 < 0 || nz2 >= n || !(h[nz2 * n + nx2] > v - 3.0)) {
                negOk = true;
                break;
              }
            }
          }
          if (!negOk) continue;
          for (let k = 1; k <= 8; k++) {
            const px = x + dx * k;
            const pz = z + dz * k;
            if (px < 0 || px >= n || pz < 0 || pz >= n) break;
            const pv = h[pz * n + px];
            const prev = h[(pz - dz) * n + (px - dx)];
            if (prev - pv >= 3.0 && v - pv >= 3.5 && pv >= sea) {
              const px2 = x + dx * (k + 2);
              const pz2 = z + dz * (k + 2);
              if (px2 < 0 || px2 >= n || pz2 < 0 || pz2 >= n || !(h[pz2 * n + px2] > v - 3.0)) {
                posOk = true;
                break;
              }
            }
          }
          if (negOk && posOk) return true;
        }
      }
      let axes = 0;
      for (const [dx, dz] of DIRS) {
        let neg = false;
        let pos = false;
        for (let k = 1; k <= 3; k++) {
          const nx = x - dx * k;
          const nz = z - dz * k;
          if (nx < 0 || nx >= n || nz < 0 || nz >= n) break;
          const nv = h[nz * n + nx];
          const prev = h[(nz + dz) * n + (nx + dx)];
          if (nv >= sea && v - nv >= 5.0 && prev - nv >= 3.5) {
            neg = true;
            break;
          }
        }
        for (let k = 1; k <= 3; k++) {
          const px = x + dx * k;
          const pz = z + dz * k;
          if (px < 0 || px >= n || pz < 0 || pz >= n) break;
          const pv = h[pz * n + px];
          const prev = h[(pz - dz) * n + (px - dx)];
          if (pv >= sea && v - pv >= 5.0 && prev - pv >= 3.5) {
            pos = true;
            break;
          }
        }
        if (neg && pos) axes++;
      }
      if (axes >= 3) return true;
    }
  }
  return false;
}

/**
 * Computes smoothed vertex overrides for narrow two-sided road viaduct ridges
 * and sharp needle spires where baked `world-<region>.json` diverges above
 * client-authored terrain heights.
 */
export function healRegionTerrain(raw, baked, authoredHeight) {
  const n = raw.size + 1;
  const ah = authoredHeight;
  const h = Float32Array.from(ah);
  const hasBaked = new Uint8Array(n * n);
  for (const [idx, val] of baked.h) {
    if (idx >= 0 && idx < h.length && typeof val === "number" && Number.isFinite(val)) {
      h[idx] = val;
      hasBaked[idx] = 1;
    }
  }
  const pathCorridor = buildPathCorridor(raw, n);
  const bad = new Uint8Array(n * n);
  const sea = raw.seaLevel ?? 0;

  for (let z = 0; z < n; z++) {
    for (let x = 0; x < n; x++) {
      const idx = z * n + x;
      if (!hasBaked[idx]) continue;
      const v = h[idx];
      if (v - ah[idx] < 3.0) continue;
      if (pathCorridor[idx]) {
        for (const [dx, dz] of DIRS) {
          let negOk = false;
          let posOk = false;
          for (let k = 1; k <= 8; k++) {
            const nx = x - dx * k;
            const nz = z - dz * k;
            if (nx < 0 || nx >= n || nz < 0 || nz >= n) break;
            const nv = h[nz * n + nx];
            const prev = h[(nz + dz) * n + (nx + dx)];
            if (prev - nv >= 3.0 && v - nv >= 3.5 && nv >= sea) {
              const nx2 = x - dx * (k + 2);
              const nz2 = z - dz * (k + 2);
              if (nx2 < 0 || nx2 >= n || nz2 < 0 || nz2 >= n || !(h[nz2 * n + nx2] > v - 3.0)) {
                negOk = true;
                break;
              }
            }
          }
          if (!negOk) continue;
          for (let k = 1; k <= 8; k++) {
            const px = x + dx * k;
            const pz = z + dz * k;
            if (px < 0 || px >= n || pz < 0 || pz >= n) break;
            const pv = h[pz * n + px];
            const prev = h[(pz - dz) * n + (px - dx)];
            if (prev - pv >= 3.0 && v - pv >= 3.5 && pv >= sea) {
              const px2 = x + dx * (k + 2);
              const pz2 = z + dz * (k + 2);
              if (px2 < 0 || px2 >= n || pz2 < 0 || pz2 >= n || !(h[pz2 * n + px2] > v - 3.0)) {
                posOk = true;
                break;
              }
            }
          }
          if (negOk && posOk) {
            bad[idx] = 1;
            break;
          }
        }
      }
      if (!bad[idx]) {
        let axes = 0;
        for (const [dx, dz] of DIRS) {
          let neg = false;
          let pos = false;
          for (let k = 1; k <= 3; k++) {
            const nx = x - dx * k;
            const nz = z - dz * k;
            if (nx < 0 || nx >= n || nz < 0 || nz >= n) break;
            const nv = h[nz * n + nx];
            const prev = h[(nz + dz) * n + (nx + dx)];
            if (nv >= sea && v - nv >= 5.0 && prev - nv >= 3.5) {
              neg = true;
              break;
            }
          }
          for (let k = 1; k <= 3; k++) {
            const px = x + dx * k;
            const pz = z + dz * k;
            if (px < 0 || px >= n || pz < 0 || pz >= n) break;
            const pv = h[pz * n + px];
            const prev = h[(pz - dz) * n + (px - dx)];
            if (pv >= sea && v - pv >= 5.0 && prev - pv >= 3.5) {
              pos = true;
              break;
            }
          }
          if (neg && pos) axes++;
        }
        if (axes >= 3) bad[idx] = 1;
      }
    }
  }

  for (let pass = 0; pass < 2; pass++) {
    const add = [];
    for (let z = 0; z < n; z++) {
      for (let x = 0; x < n; x++) {
        const idx = z * n + x;
        if (bad[idx] || !hasBaked[idx] || h[idx] - ah[idx] < 2.5) continue;
        let adjBad = false;
        let minOk = Infinity;
        for (const [dx, dz] of CARDINALS) {
          const nx = x + dx;
          const nz = z + dz;
          if (nx < 0 || nx >= n || nz < 0 || nz >= n) continue;
          const ni = nz * n + nx;
          if (bad[ni]) adjBad = true;
          else minOk = Math.min(minOk, h[ni]);
        }
        if (adjBad && h[idx] - minOk >= 3.0) add.push(idx);
      }
    }
    for (const idx of add) bad[idx] = 1;
  }

  const badIndices = [];
  for (let i = 0; i < bad.length; i++) if (bad[i]) badIndices.push(i);
  if (!badIndices.length) return [];

  const healed = Float32Array.from(h);
  for (let pass = 0; pass < 40; pass++) {
    for (const i of badIndices) {
      const x = i % n;
      const z = (i - x) / n;
      let sum = 0;
      let cnt = 0;
      for (const [dx, dz] of CARDINALS) {
        const nx = x + dx;
        const nz = z + dz;
        if (nx >= 0 && nx < n && nz >= 0 && nz < n) {
          const ni = nz * n + nx;
          if (pass === 0 && bad[ni]) continue;
          sum += healed[ni];
          cnt++;
        }
      }
      if (cnt > 0) healed[i] = sum / cnt;
    }
  }

  const out = [];
  for (const i of badIndices) {
    const val = Math.round(healed[i] * 8) / 8;
    if (Math.abs(val - h[i]) >= 0.5) out.push(i, val);
  }
  return out;
}

async function computeSingleRegionDeltas(assetsDir, reg, rawBundlePath = null, bakedAssetPath = null) {
  const rawPath = path.join(assetsDir, `${reg}.json`);
  const bakedPath = bakedAssetPath ?? path.join(assetsDir, `world-${reg}.json`);
  const rawBundle = rawBundlePath ? JSON.parse(fs.readFileSync(rawBundlePath, "utf8")) : null;
  const raw = rawBundle ? rawBundle[reg] : JSON.parse(fs.readFileSync(rawPath, "utf8"));
  const baked = JSON.parse(fs.readFileSync(bakedPath, "utf8"));
  if (!raw.size || !Array.isArray(baked.h) || !baked.h.length) return [];
  const n = raw.size + 1;
  const hQuick = new Float32Array(n * n).fill(NaN);
  const hasBaked = new Uint8Array(n * n);
  for (const [idx, val] of baked.h) {
    if (idx >= 0 && idx < hQuick.length && typeof val === "number") {
      hQuick[idx] = val;
      hasBaked[idx] = 1;
    }
  }
  const corridor = buildPathCorridor(raw, n);
  if (!hasAnySharpRidge(hQuick, hasBaked, corridor, n, raw.seaLevel ?? 0)) return [];

  const nb = {};
  for (const lk of raw.links || []) {
    const nbPath = lk.to ? path.join(assetsDir, `${lk.to}.json`) : null;
    if (rawBundle?.[lk.to]) nb[lk.edge] = rawBundle[lk.to];
    else if (nbPath && fs.existsSync(nbPath)) nb[lk.edge] = JSON.parse(fs.readFileSync(nbPath, "utf8"));
  }
  const terrainBuilder = await loadTerrainBuilder(assetsDir);
  const ah = terrainBuilder(raw, [], [], [], undefined, nb).height;
  return healRegionTerrain(raw, baked, ah);
}

function runWorker(scriptPath, projectRoot, reg, rawBundlePath = null, bakedAssetPath = null) {
  return new Promise((resolve, reject) => {
    execFile(process.execPath, [
      scriptPath,
      "--worker",
      projectRoot,
      reg,
      rawBundlePath ?? "",
      bakedAssetPath ?? "",
    ], { maxBuffer: 64 * 1024 * 1024 }, (err, stdout, stderr) => {
      if (err) {
        reject(new Error(`terrain-heal worker failed for ${reg}: ${err.message}\n${stderr}`));
        return;
      }
      resolve(JSON.parse(stdout));
    });
  });
}

function findRefreshedTerrainInputs(projectRoot) {
  const assetsDir = path.join(projectRoot, "assets");
  const sourceDir = path.join(projectRoot, "client-source", "assets");
  const gamePath = path.join(assetsDir, "game.js");
  const manifestPath = path.join(assetsDir, "client-assets.json");
  if (!fs.existsSync(gamePath) || !fs.existsSync(manifestPath)) return [];

  const game = fs.readFileSync(gamePath, "utf8");
  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  const sourceByAlias = new Map(Object.entries(manifest.aliases ?? {}).map(([source, alias]) => [alias, source]));
  const resolveSourcePath = (asset) => {
    const source = sourceByAlias.get(asset);
    if (source && fs.existsSync(path.join(sourceDir, source))) return path.join(sourceDir, source);
    const outputPath = path.join(assetsDir, asset);
    return fs.existsSync(outputPath) ? outputPath : null;
  };

  const worldAssets = new Map();
  for (const [, region, symbol] of game.matchAll(/"\.\.\/\.\.\/\.\.\/content\/regions\/world-([^"]+)\.json":([\w$]+)/g)) {
    if (region.startsWith("cave-") || region.startsWith("room-")) continue;
    const escapedSymbol = symbol.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const assetMatch = new RegExp(`\\b${escapedSymbol}=\\x60/assets/([^\\x60]+\\.json)\\x60`).exec(game);
    const assetPath = assetMatch ? resolveSourcePath(assetMatch[1]) : null;
    if (assetPath) worldAssets.set(region, assetPath);
  }
  if (!worldAssets.size) return null;

  const normalize = (value) => value.toLowerCase().replace(/[^a-z0-9]/g, "");
  const rawMaps = new Map();
  const jsonSources = Object.keys(manifest.aliases ?? {}).filter((source) => source.endsWith(".json"));
  for (const source of jsonSources) {
    const sourcePath = path.join(sourceDir, source);
    if (!fs.existsSync(sourcePath)) continue;
    const raw = JSON.parse(fs.readFileSync(sourcePath, "utf8"));
    if (raw.size !== 1024 || !Array.isArray(raw.paths) || typeof raw.name !== "string") continue;
    const region = [...worldAssets.keys()].find((candidate) => normalize(candidate) === normalize(raw.name));
    if (region) rawMaps.set(region, raw);
  }

  const rawBundle = Object.fromEntries(rawMaps);
  const inputs = [...rawMaps.keys()].map((reg) => ({ reg, raw: rawMaps.get(reg), bakedPath: worldAssets.get(reg) }));
  return inputs.length ? { inputs, rawBundle } : null;
}

export async function buildTerrainHealsAsset(projectRoot = process.cwd()) {
  const assetsDir = path.join(projectRoot, "assets");
  const modDir = path.join(projectRoot, "mods", "legacy-client-features");
  const cachePath = path.join(modDir, "terrain-heals-cache.json");
  const outDir = path.join(modDir, "assets");
  const outPath = path.join(outDir, "world-terrain-heals.json");

  if (!fs.existsSync(path.join(assetsDir, "names.js"))) {
    return { hash: "empty", regions: 0, entries: 0, bytes: 0 };
  }

  let worldFiles = fs.readdirSync(assetsDir)
    .filter((f) => f.startsWith("world-") && f.endsWith(".json") && !f.endsWith(".spec.json") && !f.startsWith("world-room-"))
    .sort();
  const refreshed = worldFiles.length ? null : findRefreshedTerrainInputs(projectRoot);
  if (!worldFiles.length && !refreshed) {
    return { hash: "empty", regions: 0, entries: 0, bytes: 0 };
  }

  let cache = { version: ALGO_VERSION, regions: {} };
  try {
    const parsed = JSON.parse(fs.readFileSync(cachePath, "utf8"));
    if (parsed?.version === ALGO_VERSION && parsed.regions && typeof parsed.regions === "object") {
      cache = parsed;
    }
  } catch { /* rebuild cold cache */ }

  let cacheDirty = false;
  const output = {};
  let totalEntries = 0;
  const pending = [];

  for (const wf of worldFiles) {
    const reg = wf.slice(6, -5);
    if (reg.startsWith("cave-")) continue;
    const rawPath = path.join(assetsDir, `${reg}.json`);
    const bakedPath = path.join(assetsDir, wf);
    if (!fs.existsSync(rawPath)) continue;

    const sig = `${fileSig(rawPath)}|${fileSig(bakedPath)}`;
    const cached = cache.regions[reg];
    if (cached && cached.sig === sig && Array.isArray(cached.deltas)) {
      if (cached.deltas.length) {
        output[`world-${reg}`] = cached.deltas;
        totalEntries += cached.deltas.length / 2;
      }
      continue;
    }
    pending.push({ reg, sig });
  }
  for (const input of refreshed?.inputs ?? []) {
    const sig = `${crypto.createHash("sha256").update(JSON.stringify(input.raw)).digest("hex")}|${fileSig(input.bakedPath)}`;
    const cached = cache.regions[input.reg];
    if (cached && cached.sig === sig && Array.isArray(cached.deltas)) {
      if (cached.deltas.length) {
        output[`world-${input.reg}`] = cached.deltas;
        totalEntries += cached.deltas.length / 2;
      }
      continue;
    }
    pending.push({ ...input, sig });
  }

  let temporaryBundleDir = null;
  const refreshedPending = pending.some((input) => input.raw);
  if (refreshedPending) {
    temporaryBundleDir = fs.mkdtempSync(path.join(os.tmpdir(), "pokefrontier-terrain-heals-"));
    fs.writeFileSync(path.join(temporaryBundleDir, "raw-maps.json"), JSON.stringify(refreshed.rawBundle));
  }
  try {
    if (pending.length === 1) {
      const { reg, sig, raw, bakedPath } = pending[0];
      const rawBundlePath = raw ? path.join(temporaryBundleDir, "raw-maps.json") : null;
      const deltas = await computeSingleRegionDeltas(assetsDir, reg, rawBundlePath, bakedPath);
      cache.regions[reg] = { sig, deltas };
      cacheDirty = true;
      if (deltas.length) {
        output[`world-${reg}`] = deltas;
        totalEntries += deltas.length / 2;
        console.log(`terrain-heal ${reg}: ${deltas.length / 2} vertices fixed`);
      }
    } else if (pending.length > 1) {
      const selfPath = new URL(import.meta.url).pathname;
      const concurrency = Math.max(1, Math.min(8, os.cpus()?.length || 4, pending.length));
      let cursor = 0;
      const workers = Array.from({ length: concurrency }, async () => {
        while (cursor < pending.length) {
          const { reg, sig, raw, bakedPath } = pending[cursor++];
          const rawBundlePath = raw ? path.join(temporaryBundleDir, "raw-maps.json") : null;
          const deltas = await runWorker(selfPath, projectRoot, reg, rawBundlePath, bakedPath);
          cache.regions[reg] = { sig, deltas };
          cacheDirty = true;
          if (deltas.length) {
            output[`world-${reg}`] = deltas;
            totalEntries += deltas.length / 2;
            console.log(`terrain-heal ${reg}: ${deltas.length / 2} vertices fixed`);
          }
        }
      });
      await Promise.all(workers);
    }
  } finally {
    if (temporaryBundleDir) fs.rmSync(temporaryBundleDir, { recursive: true, force: true });
  }

  fs.mkdirSync(outDir, { recursive: true });
  const jsonText = JSON.stringify(output);
  if (cacheDirty) {
    fs.writeFileSync(cachePath, JSON.stringify(cache));
  }
  const prevText = fs.existsSync(outPath) ? fs.readFileSync(outPath, "utf8") : "";
  if (prevText !== jsonText) {
    fs.writeFileSync(outPath, jsonText);
  }
  const hash = crypto.createHash("sha256").update(jsonText).digest("hex").slice(0, 8);
  return { hash, regions: Object.keys(output).length, entries: totalEntries, bytes: jsonText.length };
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  if (process.argv[2] === "--worker") {
    const projectRoot = process.argv[3];
    const reg = process.argv[4];
    const rawBundlePath = process.argv[5] || null;
    const bakedAssetPath = process.argv[6] || null;
    const deltas = await computeSingleRegionDeltas(path.join(projectRoot, "assets"), reg, rawBundlePath, bakedAssetPath);
    process.stdout.write(JSON.stringify(deltas));
  } else {
    const res = await buildTerrainHealsAsset();
    console.log(`Built world-terrain-heals.json: ${res.regions} regions, ${res.entries} vertices, ${(res.bytes / 1024).toFixed(1)} KB (hash ${res.hash}).`);
  }
}
