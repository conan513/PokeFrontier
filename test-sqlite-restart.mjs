import { SqliteStore } from "./sqlite-store.mjs";

const key = `restart-test-${Date.now()}`;
const value = { saved: true, at: Date.now() };
let store = new SqliteStore("data");
store.set(key, value);
store.close();
store = new SqliteStore("data");
const restored = store.get(key);
store.db.prepare("DELETE FROM kv WHERE name=?").run(key);
store.close();
if (JSON.stringify(restored) !== JSON.stringify(value)) {
  throw new Error("SQLite value did not survive reopen");
}
console.log("SQLite reopen persistence: ok");
