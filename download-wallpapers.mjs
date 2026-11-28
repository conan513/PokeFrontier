import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(fileURLToPath(import.meta.url));
const wallpapersDir = path.join(root, "wallpapers");
fs.mkdirSync(wallpapersDir, { recursive: true });

for (let index = 0; index < 5; index++) {
  const name = `${index}.webp`;
  const response = await fetch(`https://pokem.onl/wallpapers/${name}`, {
    headers: { "user-agent": "Mozilla/5.0" },
    signal: AbortSignal.timeout(20000),
  });
  if (!response.ok) {
    throw new Error(`Could not download wallpaper ${name}: HTTP ${response.status}`);
  }
  const bytes = Buffer.from(await response.arrayBuffer());
  if (!bytes.length) throw new Error(`Downloaded wallpaper ${name} is empty`);
  fs.writeFileSync(path.join(wallpapersDir, name), bytes);
  console.log(`Downloaded wallpaper ${name} (${bytes.length} bytes)`);
}