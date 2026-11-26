import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(fileURLToPath(import.meta.url));
const mapsDir = path.join(root, "maps");
const indexFile = path.join(mapsDir, "index.json");

function collectMapFiles(indexData) {
  const files = new Set();
  if (indexData && typeof indexData === "object" && !Array.isArray(indexData)) {
    for (const [name, meta] of Object.entries(indexData)) {
      if (meta && typeof meta === "object" && typeof meta.h === "string" && meta.h) {
        files.add(`${name}.${meta.h}.png`);
      } else if (typeof meta === "string" && /\.(png|webp|jpg|jpeg|json)$/i.test(meta)) {
        files.add(meta.replace(/^\/+maps\//, "").replace(/^\/+/, ""));
      }
    }
  }
  return [...files];
}

fs.mkdirSync(mapsDir, { recursive: true });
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
  if (fs.existsSync(indexFile)) {
    indexJson = JSON.parse(fs.readFileSync(indexFile, "utf8"));
  }
}

if (!indexJson) {
  console.log("Maps index unavailable; skipping map download.");
  process.exit(0);
}

const mapFiles = collectMapFiles(indexJson);
const missing = mapFiles.filter((f) => !fs.existsSync(path.join(mapsDir, f)));
console.log(`Map assets: ${mapFiles.length} total, ${mapFiles.length - missing.length} already cached, ${missing.length} to fetch.`);

let ok = 0;
let failed = 0;
let next = 0;
await Promise.all(Array.from({ length: 6 }, async () => {
  while (next < missing.length) {
    const rel = missing[next++];
    const dest = path.join(mapsDir, rel);
    try {
      const res = await fetch(`https://pokem.onl/maps/${rel}`, {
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
if (mapFiles.length > 0 && failed === 0) {
  const active = new Set(mapFiles);
  for (const entry of fs.readdirSync(mapsDir, { withFileTypes: true })) {
    if (entry.isFile() && entry.name !== "index.json" && !active.has(entry.name)) {
      fs.rmSync(path.join(mapsDir, entry.name), { force: true });
      pruned++;
    }
  }
}

console.log(`Maps done! Downloaded: ${ok}, failed: ${failed}, pruned old: ${pruned}.`);
