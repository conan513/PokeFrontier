import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { brotliDecompressSync, gunzipSync } from "node:zlib";

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "pokefrontier-static-assets-"));
const previousCwd = process.cwd();
const aliases = JSON.parse(fs.readFileSync(new URL("./assets/client-assets.json", import.meta.url), "utf8")).aliases;
let server;
let sqlite;

try {
  const assetsDir = path.join(tempDir, "assets");
  const mapsDir = path.join(tempDir, "maps");
  const chunksDir = path.join(tempDir, "chunks");
  fs.mkdirSync(assetsDir, { recursive: true });
  fs.mkdirSync(mapsDir, { recursive: true });
  fs.mkdirSync(chunksDir, { recursive: true });
  const payload = JSON.stringify({ map: "terrain-grid-".repeat(4096) });
  fs.writeFileSync(path.join(assetsDir, "JS5IGZ_f.json"), payload);
  fs.writeFileSync(path.join(assetsDir, "C51AiKIh5.json"), payload);
  fs.writeFileSync(path.join(assetsDir, "BcZbb-99.json"), payload);
  fs.writeFileSync(path.join(assetsDir, "world-test.json"), payload);
  fs.writeFileSync(path.join(assetsDir, "client-assets.json"), JSON.stringify({ aliases }));
  const mapPreview = Buffer.from("map preview fixture");
  fs.writeFileSync(path.join(mapsDir, "sample.png"), mapPreview);
  const stableChunk = Buffer.from("stable-chunk-payload");
  fs.writeFileSync(path.join(chunksDir, "sample.pk"), stableChunk);
  process.chdir(tempDir);

  const [{ isContentHashedAsset, safeStatic }, state] = await Promise.all([
    import("./server/assets.js"),
    import("./server/state.js"),
  ]);
  for (const alias of Object.keys(aliases)) {
    assert.equal(isContentHashedAsset(`/assets/${alias}`), true, `expected hashed cache policy for ${alias}`);
  }
  assert.equal(isContentHashedAsset("/assets/world-test.json"), false);
  assert.equal(isContentHashedAsset("/maps/sample.abcdef123456.png"), true);
  assert.equal(isContentHashedAsset("/chunks/part.abcdef123456.pk"), true);
  assert.equal(isContentHashedAsset("/assets/favicon-32.png"), false);
  sqlite = state.sqlite;
  const upstreamRequests = [];
  server = http.createServer((req, res) => safeStatic(req, res, {
    upstream: async (pathname, file) => {
      upstreamRequests.push({ pathname, file });
      return Buffer.from("upstream fixture");
    },
  }));
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const request = (pathname, acceptEncoding, extraHeaders = {}) => new Promise((resolve, reject) => {
    const req = http.request({
      hostname: "127.0.0.1",
      port: server.address().port,
      path: pathname,
      headers: {
        ...(acceptEncoding ? { "accept-encoding": acceptEncoding } : {}),
        ...extraHeaders,
      },
    }, (res) => {
      const chunks = [];
      res.on("data", (chunk) => chunks.push(chunk));
      res.on("end", () => resolve({
        status: res.statusCode,
        headers: res.headers,
        body: Buffer.concat(chunks),
      }));
    });
    req.on("error", reject);
    req.end();
  });

  const hashed = await request("/assets/JS5IGZ_f.json", "br, gzip");
  assert.equal(hashed.status, 200);
  assert.equal(hashed.headers["cache-control"], "public, max-age=31536000, immutable");
  assert.equal(hashed.headers["content-encoding"], "br");
  assert.equal(brotliDecompressSync(hashed.body).toString(), payload);

  const longOpaqueHash = await request("/assets/C51AiKIh5.json", "br");
  assert.equal(longOpaqueHash.status, 200);
  assert.equal(longOpaqueHash.headers["cache-control"], "public, max-age=31536000, immutable");

  const numericSuffixHash = await request("/assets/BcZbb-99.json", "br");
  assert.equal(numericSuffixHash.status, 200);
  assert.equal(numericSuffixHash.headers["cache-control"], "public, max-age=31536000, immutable");

  const hashedMapPreview = await request("/maps/sample.abcdef123456.png", "gzip");
  assert.equal(hashedMapPreview.status, 200);
  assert.equal(hashedMapPreview.headers["cache-control"], "public, max-age=31536000, immutable");
  assert.deepEqual(hashedMapPreview.body, mapPreview);

  const hashedChunk = await request("/chunks/sample.abcdef123456.pk", undefined, { range: "bytes=7-11" });
  assert.equal(hashedChunk.status, 206);
  assert.equal(hashedChunk.headers["cache-control"], "public, max-age=31536000, immutable");
  assert.equal(hashedChunk.headers["content-range"], `bytes 7-11/${stableChunk.length}`);
  assert.deepEqual(hashedChunk.body, stableChunk.subarray(7, 12));

  const unhashed = await request("/assets/world-test.json", "br;q=0, gzip");
  assert.equal(unhashed.status, 200);
  assert.equal(unhashed.headers["cache-control"], "no-cache, no-store, must-revalidate");
  assert.equal(unhashed.headers["content-encoding"], "gzip");
  assert.equal(gunzipSync(unhashed.body).toString(), payload);

  const fixtureNames = new Set(["JS5IGZ_f.json", "C51AiKIh5.json", "BcZbb-99.json", "world-test.json"]);
  const uncachedAlias = Object.keys(aliases).find((alias) => !fixtureNames.has(alias));
  assert.ok(uncachedAlias);
  const fallback = await request(`/assets/${uncachedAlias}`, "br");
  assert.equal(fallback.status, 200);
  assert.equal(fallback.headers["cache-control"], "public, max-age=31536000, immutable");
  assert.deepEqual(upstreamRequests.at(-1), {
    pathname: `/assets/${uncachedAlias}`,
    file: path.join(tempDir, "client-source", "assets", uncachedAlias),
  });

  console.log("Hashed static assets, stable chunk aliases, and Brotli/Gzip negotiation tests passed.");
} finally {
  if (server?.listening) await new Promise((resolve) => server.close(resolve));
  sqlite?.close();
  process.chdir(previousCwd);
  fs.rmSync(tempDir, { recursive: true, force: true });
}
