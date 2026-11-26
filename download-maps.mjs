import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(fileURLToPath(import.meta.url));
const mapsDir = path.join(root, "maps");
const indexFile = path.join(mapsDir, "index.json");

function collectMaps(indexData) {
  const entries = [];
  if (indexData && typeof indexData === "object" && !Array.isArray(indexData)) {
    for (const [name, meta] of Object.entries(indexData)) {
      if (meta && typeof meta === "object" && typeof meta.h === "string" && meta.h) {
        entries.push({ name, hash: meta.h, remote: `${name}.${meta.h}.png`, local: `${name}.png` });
      } else if (typeof meta === "string" && /\.(png|webp|jpg|jpeg|json)$/i.test(meta)) {
        const rel = meta.replace(/^\/+maps\//, "").replace(/^\/+/, "");
        entries.push({ name, hash: "", remote: rel, local: rel });
      }
    }
  }
  return entries;
}

fs.mkdirSync(mapsDir, { recursive: true });
let prevIndex = {};
if (fs.existsSync(indexFile)) {
  try {
    prevIndex = JSON.parse(fs.readFileSync(indexFile, "utf8"));
  } catch {
    prevIndex = {};
  }
}

let indexJson = null;
try {
  const res = await fetch("https://pokem.onl/maps/index.json", {
    headers: { "user-agent": "Mozilla/5.0" },
    signal: AbortSignal.timeout(20000),
  });
  if (res.ok) {
    const text = await res.text();
    fs.writeFileSync(indexFile, text);
    indexJson = JSON.parse(text);
  }
} catch {
  if (Object.keys(prevIndex).length) indexJson = prevIndex;
}

if (!indexJson) {
  console.log("Maps index unavailable; skipping map download.");
  process.exit(0);
}

const maps = collectMaps(indexJson);
let migrated = 0;
const toFetch = [];

for (const item of maps) {
  const localPath = path.join(mapsDir, item.local);
  const hashedPath = path.join(mapsDir, item.remote);
  const hashChanged = item.hash && prevIndex?.[item.name]?.h && prevIndex[item.name].h !== item.hash;

  if (!hashChanged && !fs.existsSync(localPath) && fs.existsSync(hashedPath)) {
    fs.renameSync(hashedPath, localPath);
    migrated++;
  } else if (hashChanged && fs.existsSync(hashedPath)) {
    fs.renameSync(hashedPath, localPath);
    migrated++;
  } else if (hashChanged || !fs.existsSync(localPath)) {
    toFetch.push(item);
  }
}

console.log(`Map assets: ${maps.length} total, ${maps.length - toFetch.length} ready (${migrated} renamed), ${toFetch.length} to fetch.`);

let ok = 0;
let failed = 0;
let next = 0;
await Promise.all(Array.from({ length: 6 }, async () => {
  while (next < toFetch.length) {
    const item = toFetch[next++];
    const dest = path.join(mapsDir, item.local);
    try {
      const res = await fetch(`https://pokem.onl/maps/${item.remote}`, {
        headers: { "user-agent": "Mozilla/5.0" },
        signal: AbortSignal.timeout(20000),
      });
      if (res.ok) {
        fs.mkdirSync(path.dirname(dest), { recursive: true });
        fs.writeFileSync(dest, Buffer.from(await res.arrayBuffer()));
        ok++;
      } else {
        failed++;
      }
    } catch {
      failed++;
    }
  }
}));

let pruned = 0;
if (maps.length > 0 && failed === 0) {
  const active = new Set(maps.map((m) => m.local));
  for (const entry of fs.readdirSync(mapsDir, { withFileTypes: true })) {
    if (entry.isFile() && entry.name !== "index.json" && !active.has(entry.name)) {
      fs.rmSync(path.join(mapsDir, entry.name), { force: true });
      pruned++;
    }
  }
}

console.log(`Maps done! Downloaded: ${ok}, failed: ${failed}, pruned old: ${pruned}.`);
