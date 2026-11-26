import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(fileURLToPath(import.meta.url));
const outFile = path.join(root, "data", "upstream-events.json");

try {
  const res = await fetch("https://pokem.onl/api/events", {
    headers: { "user-agent": "Mozilla/5.0" },
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) {
    console.log(`Events fetch returned HTTP ${res.status}; keeping existing local events.`);
    process.exit(0);
  }
  const data = await res.json();
  fs.mkdirSync(path.dirname(outFile), { recursive: true });
  fs.writeFileSync(outFile, JSON.stringify({ ...data, fetchedAt: Date.now() }, null, 2) + "\n", "utf8");
  const count = Array.isArray(data?.events) ? data.events.length : 0;
  console.log(`Downloaded ${count} upstream events to data/upstream-events.json`);
} catch (err) {
  console.log(`Could not download upstream events (${err.message}); keeping existing local events.`);
}
