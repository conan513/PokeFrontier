import fs from "node:fs";
import path from "node:path";
import { SqliteStore } from "./sqlite-store.mjs";

const dataDir = path.resolve("data");
const store = new SqliteStore(dataDir);
for (const name of fs.readdirSync(dataDir)) {
  if (!name.endsWith(".json")) continue;
  const key = name.slice(0, -5);
  const value = JSON.parse(fs.readFileSync(path.join(dataDir, name), "utf8"));
  store.set(key, value);
  console.log("migrated", key);
}
store.close();
