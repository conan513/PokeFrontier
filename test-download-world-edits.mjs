import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { gzipSync, gunzipSync } from "node:zlib";

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "pokefrontier-world-edits-"));
const scriptPath = fileURLToPath(new URL("./download-world-edits.mjs", import.meta.url));
const stamps = { "world-test-one": 10, "world-test-two": 20 };
const payloads = {
  "world-test-one": { at: 10, rows: [["s", 1, "one"]] },
  "world-test-two": { at: 20, rows: [["f", 2, "two"]] },
};
const fetchCounts = new Map();
let failedRegion = null;
const server = http.createServer((req, res) => {
  const url = new URL(req.url, "http://127.0.0.1");
  res.setHeader("content-type", "application/json");
  if (url.searchParams.has("stamps")) {
    res.end(JSON.stringify({ stamps }));
    return;
  }
  const region = url.searchParams.get("region");
  fetchCounts.set(region, (fetchCounts.get(region) ?? 0) + 1);
  if (region === failedRegion) {
    res.statusCode = 503;
    res.end(JSON.stringify({ error: "temporary test failure" }));
    return;
  }
  res.end(JSON.stringify(payloads[region]));
});

try {
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}/api/world/edits`;
  const runDownloader = () => new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [scriptPath], {
      cwd: tempDir,
      env: { ...process.env, WORLD_EDITS_API_BASE: baseUrl },
    });
    let stdout = "";
    let stderr = "";
    child.stdout.setEncoding("utf8").on("data", (chunk) => { stdout += chunk; });
    child.stderr.setEncoding("utf8").on("data", (chunk) => { stderr += chunk; });
    child.on("error", reject);
    child.on("close", (status, signal) => resolve({ status, signal, stdout, stderr }));
  });
  const cacheDir = path.join(tempDir, "data", "world-edits-upstream");
  const manifestPath = path.join(cacheDir, "manifest.json");
  fs.mkdirSync(cacheDir, { recursive: true });
  const legacyBytes = gzipSync(Buffer.from(JSON.stringify({ at: 9, rows: [["s", 1, "legacy"]] })));
  const legacySha256 = crypto.createHash("sha256").update(legacyBytes).digest("hex");
  const legacyFileName = `world-test-one.10.${legacySha256}.json.gz`;
  const legacyFilePath = path.join(cacheDir, legacyFileName);
  fs.writeFileSync(legacyFilePath, legacyBytes);
  fs.writeFileSync(manifestPath, JSON.stringify({
    version: 1,
    stamps,
    regions: {
      "world-test-one": {
        file: legacyFileName,
        stamp: 10,
        compressedBytes: legacyBytes.length,
        sha256: legacySha256,
      },
    },
  }));

  const initialRun = await runDownloader();
  assert.equal(initialRun.status, 0, initialRun.stderr || initialRun.stdout);
  assert.equal(fs.existsSync(legacyFilePath), false, "legacy hash-named cache file should be removed after migration");
  assert.equal(fetchCounts.get("world-test-one"), 1);
  assert.equal(fetchCounts.get("world-test-two"), 1);
  const initialManifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  assert.equal(initialManifest.regions["world-test-one"].file, "world-test-one.json.gz");
  const firstFilePath = path.join(cacheDir, "world-test-one.json.gz");
  const firstFile = fs.readFileSync(firstFilePath);
  assert.deepEqual(JSON.parse(gunzipSync(firstFile).toString("utf8")), payloads["world-test-one"]);
  assert.equal(initialManifest.regions["world-test-one"].compressedBytes, firstFile.length);
  assert.equal(
    initialManifest.regions["world-test-one"].sha256,
    crypto.createHash("sha256").update(firstFile).digest("hex"),
  );

  const unchangedRun = await runDownloader();
  assert.equal(unchangedRun.status, 0, unchangedRun.stderr || unchangedRun.stdout);
  assert.equal(fetchCounts.get("world-test-one"), 1, "unchanged region should not be downloaded again");
  assert.equal(fetchCounts.get("world-test-two"), 1, "unchanged region should not be downloaded again");

  stamps["world-test-one"] = 11;
  payloads["world-test-one"] = { at: 11, rows: [["s", 1, "updated"]] };
  const updatedRun = await runDownloader();
  assert.equal(updatedRun.status, 0, updatedRun.stderr || updatedRun.stdout);
  assert.equal(fetchCounts.get("world-test-one"), 2, "changed region should be downloaded");
  assert.equal(fetchCounts.get("world-test-two"), 1, "unchanged region should still be reused");
  const updatedManifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  assert.equal(updatedManifest.regions["world-test-one"].file, "world-test-one.json.gz");
  const updatedFile = fs.readFileSync(firstFilePath);
  assert.notDeepEqual(updatedFile, firstFile, "updated region should overwrite its stable filename");
  assert.deepEqual(JSON.parse(gunzipSync(updatedFile).toString("utf8")), payloads["world-test-one"]);

  const committedManifest = fs.readFileSync(manifestPath, "utf8");
  const unchangedFileBeforeFailure = fs.readFileSync(path.join(cacheDir, "world-test-two.json.gz"));
  stamps["world-test-two"] = 21;
  failedRegion = "world-test-two";
  const failedRun = await runDownloader();
  assert.notEqual(failedRun.status, 0, "failed region download should fail the update");
  assert.equal(fs.readFileSync(manifestPath, "utf8"), committedManifest, "failed update must not publish a partial manifest");
  assert.deepEqual(
    fs.readFileSync(path.join(cacheDir, "world-test-two.json.gz")),
    unchangedFileBeforeFailure,
    "failed download should preserve the previously cached region file",
  );
  console.log("World-edit downloader cache tests passed.");
} finally {
  await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  fs.rmSync(tempDir, { recursive: true, force: true });
}
