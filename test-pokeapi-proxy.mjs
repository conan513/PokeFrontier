import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { safeStatic } from "./server/assets.js";
import { root } from "./server/config.js";

const commit = `${Date.now().toString(16).padStart(12, "0")}${Math.random().toString(16).slice(2).padEnd(28, "0")}`.slice(0, 40);
const cacheDir = path.join(root, "client-source", "pokeapi", commit);
const oldFetch = globalThis.fetch;
const httpFetch = globalThis.fetch;
const requestedUrls = [];
globalThis.fetch = async (url) => {
  requestedUrls.push(String(url));
  return new Response("id,name\n1,Pikachu\n", { status: 200 });
};

const server = http.createServer((req, res) => safeStatic(req, res));
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
try {
  const base = `http://127.0.0.1:${server.address().port}`;
  const response = await httpFetch(`${base}/pokeapi/${commit}/pokemon_species_names.csv`);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("content-type"), "text/csv; charset=utf-8");
  assert.equal(await response.text(), "id,name\n1,Pikachu\n");
  assert.deepEqual(requestedUrls, [
    `https://raw.githubusercontent.com/PokeAPI/pokeapi/${commit}/data/v2/csv/pokemon_species_names.csv`,
  ]);

  const cached = await httpFetch(`${base}/pokeapi/${commit}/pokemon_species_names.csv`);
  assert.equal(await cached.text(), "id,name\n1,Pikachu\n");
  assert.equal(requestedUrls.length, 1);

  const invalid = await httpFetch(`${base}/pokeapi/${commit}/../secret.csv`);
  assert.equal(invalid.status, 404);
  assert.equal(requestedUrls.length, 1);
  console.log("Versioned PokeAPI CSV proxy, cache, and path validation passed.");
} finally {
  globalThis.fetch = oldFetch;
  await new Promise((resolve) => server.close(resolve));
  fs.rmSync(cacheDir, { recursive: true, force: true });
}
