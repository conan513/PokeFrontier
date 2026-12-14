import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { gzipSync } from "node:zlib";

const root = process.cwd();
const cacheDir = path.join(root, "data", "world-edits-upstream");
const manifestPath = path.join(cacheDir, "manifest.json");
const upstreamUrl = new URL(
  process.env.WORLD_EDITS_API_BASE ?? "https://api.pokem.onl/api/world/edits",
);
const concurrency = 2;
const regionPattern = /^world-[a-z0-9][a-z0-9-]*$/i;

function atomicWrite(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const temporary = `${file}.${process.pid}.tmp`;
  try {
    fs.writeFileSync(temporary, data);
    fs.renameSync(temporary, file);
  } catch (error) {
    fs.rmSync(temporary, { force: true });
    throw error;
  }
}

function readPreviousManifest() {
  if (!fs.existsSync(manifestPath)) return { stamps: {}, regions: {} };
  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  if (manifest?.version !== 1
    || !manifest.stamps || typeof manifest.stamps !== "object" || Array.isArray(manifest.stamps)
    || !manifest.regions || typeof manifest.regions !== "object" || Array.isArray(manifest.regions)) {
    throw new Error(`Invalid world-edit cache manifest: ${manifestPath}`);
  }
  return manifest;
}

async function fetchJson(url, label) {
  const response = await fetch(url, {
    headers: { accept: "application/json", "user-agent": "Mozilla/5.0" },
    signal: AbortSignal.timeout(180_000),
  });
  if (!response.ok) throw new Error(`${label} returned HTTP ${response.status}`);
  return response.json();
}

function fileSha256(data) {
  return crypto.createHash("sha256").update(data).digest("hex");
}

function isValidCachedRegion(region, stamp, previous) {
  if (Number(previous.stamps?.[region]) !== stamp) return false;
  const record = previous.regions?.[region];
  if (!record || record.stamp !== stamp || typeof record.sha256 !== "string") return false;
  if (!/^[a-f0-9]{64}$/i.test(record.sha256) || record.file !== `${region}.json.gz`) return false;
  const file = path.join(cacheDir, record.file);
  if (!fs.existsSync(file)) return false;
  const bytes = fs.readFileSync(file);
  return bytes.length === record.compressedBytes && fileSha256(bytes) === record.sha256;
}

async function downloadRegion(region, stamp) {
  const url = new URL(upstreamUrl);
  url.searchParams.set("region", region);
  const payload = await fetchJson(url, `world edits for ${region}`);
  if (!Array.isArray(payload?.rows) || !Number.isSafeInteger(Number(payload.at))) {
    throw new Error(`Invalid world-edit response for ${region}`);
  }
  const compressed = gzipSync(Buffer.from(JSON.stringify(payload)));
  const sha256 = fileSha256(compressed);
  const fileName = `${region}.json.gz`;
  const file = path.join(cacheDir, fileName);
  const stagedFile = `${file}.${process.pid}.stage`;
  atomicWrite(stagedFile, compressed);
  return {
    stagedFile,
    record: {
      file: fileName,
      stamp,
      at: Number(payload.at),
      rows: payload.rows.length,
      compressedBytes: compressed.length,
      sha256,
    },
  };
}

const previous = readPreviousManifest();
const stampsUrl = new URL(upstreamUrl);
stampsUrl.searchParams.set("stamps", "");
const stampPayload = await fetchJson(stampsUrl, "world-edit stamps");
if (!stampPayload?.stamps || typeof stampPayload.stamps !== "object" || Array.isArray(stampPayload.stamps)) {
  throw new Error("Invalid official world-edit stamps response");
}

const stamps = {};
for (const [region, value] of Object.entries(stampPayload.stamps)) {
  const stamp = Number(value);
  if (!regionPattern.test(region) || !Number.isSafeInteger(stamp) || stamp < 0) {
    throw new Error(`Invalid world-edit stamp for ${region}`);
  }
  stamps[region] = stamp;
}

const regions = Object.keys(stamps).sort();
const nextRegions = {};
const pending = [];
for (const region of regions) {
  const stamp = stamps[region];
  if (isValidCachedRegion(region, stamp, previous)) {
    nextRegions[region] = previous.regions[region];
  } else {
    pending.push(region);
  }
}

console.log(`World edits: ${regions.length} regions; downloading ${pending.length}, reusing ${regions.length - pending.length}.`);
let completed = 0;
let downloadedBytes = 0;
const failures = [];
const stagedFiles = new Map();
let next = 0;
await Promise.all(Array.from({ length: Math.min(concurrency, pending.length) }, async () => {
  while (next < pending.length) {
    const region = pending[next++];
    try {
      const { record, stagedFile } = await downloadRegion(region, stamps[region]);
      nextRegions[region] = record;
      stagedFiles.set(region, stagedFile);
      downloadedBytes += record.compressedBytes;
    } catch (error) {
      failures.push({ region, error });
      console.error(`World edits download failed for ${region}: ${error.message}`);
    } finally {
      completed++;
      console.log(`World edits progress: ${completed}/${pending.length}`);
    }
  }
}));

if (failures.length > 0) {
  for (const stagedFile of stagedFiles.values()) fs.rmSync(stagedFile, { force: true });
  throw new AggregateError(
    failures.map(({ error }) => error),
    `Could not download world edits for ${failures.map(({ region }) => region).join(", ")}`,
  );
}

const manifest = {
  version: 1,
  fetchedAt: Date.now(),
  stamps,
  regions: nextRegions,
};
const committedFiles = [];
try {
  for (const region of pending) {
    const file = path.join(cacheDir, nextRegions[region].file);
    const stagedFile = stagedFiles.get(region);
    const hadPreviousFile = fs.existsSync(file);
    const backupFile = `${file}.${process.pid}.${Date.now()}.bak`;
    if (hadPreviousFile) fs.renameSync(file, backupFile);
    try {
      fs.renameSync(stagedFile, file);
    } catch (error) {
      if (hadPreviousFile) fs.renameSync(backupFile, file);
      throw error;
    }
    committedFiles.push({ file, backupFile, hadPreviousFile });
  }
  atomicWrite(manifestPath, `${JSON.stringify(manifest)}\n`);
} catch (error) {
  for (const { file, backupFile, hadPreviousFile } of committedFiles.reverse()) {
    fs.rmSync(file, { force: true });
    if (hadPreviousFile) fs.renameSync(backupFile, file);
  }
  for (const stagedFile of stagedFiles.values()) fs.rmSync(stagedFile, { force: true });
  throw error;
}

for (const { backupFile, hadPreviousFile } of committedFiles) {
  if (hadPreviousFile) fs.rmSync(backupFile, { force: true });
}
for (const [region, record] of Object.entries(previous.regions)) {
  const recordStamp = Number(record?.stamp);
  if (!regionPattern.test(region)
    || !Number.isSafeInteger(recordStamp)
    || typeof record.sha256 !== "string"
    || !/^[a-f0-9]{64}$/i.test(record.sha256)) continue;
  const legacyFileName = `${region}.${recordStamp}.${record.sha256}.json.gz`;
  if (record.file === legacyFileName && record.file !== nextRegions[region]?.file) {
    fs.rmSync(path.join(cacheDir, record.file), { force: true });
  }
}
console.log(`World edits ready: ${regions.length} regions, ${downloadedBytes} compressed bytes downloaded.`);
