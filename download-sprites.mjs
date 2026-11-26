import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(fileURLToPath(import.meta.url));
const cacheDir = path.join(root, "data", "sprites-cache");
const srcFile = path.join(root, "assets", "src.js");
const dryRun = process.argv.includes("--dry-run");
const skipShiny = process.argv.includes("--no-shiny");

function collectSpriteIds() {
  const ids = new Set();
  let maxDex = 1025;
  if (fs.existsSync(srcFile)) {
    const src = fs.readFileSync(srcFile, "utf8");
    const maxMatch = src.slice(0, 600).match(/\bc=(\d{3,4})\b/);
    if (maxMatch) maxDex = Number(maxMatch[1]);
    for (const m of src.slice(0, 12000).matchAll(/\[(\d{4,5}),\{/g)) {
      ids.add(Number(m[1]));
    }
  }
  for (let i = 1; i <= maxDex; i++) ids.add(i);
  return [...ids].sort((a, b) => a - b);
}

const ids = collectSpriteIds();
const tasks = [];
for (const id of ids) {
  tasks.push({ url: `https://pokem.onl/api/sprites/${id}`, file: path.join(cacheDir, `${id}.bin`) });
  if (!skipShiny) {
    tasks.push({ url: `https://pokem.onl/api/sprites/${id}/shiny`, file: path.join(cacheDir, `${id}-shiny.bin`) });
  }
}

const missing = tasks.filter((t) => !fs.existsSync(t.file));
console.log(`Sprite targets: ${tasks.length} total (${ids.length} species/forms), ${tasks.length - missing.length} already cached, ${missing.length} to fetch.`);

if (dryRun || missing.length === 0) {
  process.exit(0);
}

fs.mkdirSync(cacheDir, { recursive: true });
let next = 0;
let ok = 0;
let notFound = 0;
let failed = 0;

const workers = Array.from({ length: 12 }, async () => {
  while (next < missing.length) {
    const idx = next++;
    const { url, file } = missing[idx];
    try {
      const res = await fetch(url, {
        headers: { "user-agent": "Mozilla/5.0" },
        signal: AbortSignal.timeout(20000),
      });
      if (res.status === 404) {
        notFound++;
      } else if (res.ok) {
        const buf = Buffer.from(await res.arrayBuffer());
        fs.writeFileSync(file, buf);
        ok++;
      } else {
        failed++;
      }
    } catch {
      failed++;
    }
    const done = ok + notFound + failed;
    if (done % 100 === 0 || done === missing.length) {
      console.log(`Progress: ${done}/${missing.length} (downloaded: ${ok}, 404: ${notFound}, failed: ${failed})`);
    }
  }
});

await Promise.all(workers);
console.log(`Done! Downloaded: ${ok}, unavailable (404): ${notFound}, failed: ${failed}.`);
