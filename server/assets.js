import fs from "node:fs";
import path from "node:path";
import { Readable } from "node:stream";
import { constants as zlibConstants, createBrotliCompress, createGzip } from "node:zlib";
import { root } from "./config.js";
import { inflightAssets, worldWarmStatus } from "./state.js";
import { json } from "./utils.js";
import { resolveModOverride } from "./mods.js";
import { canAccessLocalRomSource } from "./local-rom-access.js";

export function upstreamAsset(pathname, file, fetchImpl = fetch) {
  const pending = inflightAssets.get(pathname);
  if (pending) return pending;
  const task = fetchImpl(`https://pokem.onl${pathname}`, {
    headers: { "user-agent": "Mozilla/5.0" },
    signal: AbortSignal.timeout(60000),
  }).then(async (response) => {
    if (!response.ok) return null;
    const content = Buffer.from(await response.arrayBuffer());
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, content);
    return content;
  }).finally(() => inflightAssets.delete(pathname));
  inflightAssets.set(pathname, task);
  return task;
}

function pokeApiRequest(pathname) {
  const match = pathname.match(/^\/pokeapi\/([a-f0-9]{7,40})\/([a-z0-9_]+\.csv)$/i);
  if (!match) return null;
  return { commit: match[1], filename: match[2] };
}

export async function upstreamPokeApiAsset(pathname, file, fetchImpl = fetch) {
  const request = pokeApiRequest(pathname);
  if (!request) return null;
  const pending = inflightAssets.get(pathname);
  if (pending) return pending;
  const task = fetchImpl(
    `https://raw.githubusercontent.com/PokeAPI/pokeapi/${request.commit}/data/v2/csv/${request.filename}`,
    { headers: { "user-agent": "Mozilla/5.0" }, signal: AbortSignal.timeout(30000) },
  ).then(async (response) => {
    if (!response.ok) return null;
    const content = Buffer.from(await response.arrayBuffer());
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, content);
    return content;
  }).finally(() => inflightAssets.delete(pathname));
  inflightAssets.set(pathname, task);
  return task;
}

export async function warmWorldChunks() {
  const mainFile = path.join(root, "assets", "game.js");
  if (!fs.existsSync(mainFile)) return;
  const source = fs.readFileSync(mainFile, "utf8");
  const chunks = [...new Set([...source.matchAll(/import\(`\.\/(world-[A-Za-z0-9_-]+\.js)`\)/g)].map((match) => match[1]))];
  const missing = chunks.filter((name) => !fs.existsSync(path.join(root, "assets", name)));
  worldWarmStatus.total = chunks.length;
  let next = 0;
  const workers = Array.from({ length: 6 }, async () => {
    while (next < missing.length) {
      const name = missing[next++];
      try {
        const content = await upstreamAsset(`/assets/${name}`, path.join(root, "assets", name));
        if (content) worldWarmStatus.cached++;
        else worldWarmStatus.failed++;
      } catch {
        worldWarmStatus.failed++;
      }
    }
  });
  await Promise.all(workers);
  worldWarmStatus.done = true;
  console.log(`World chunk warmup: ${worldWarmStatus.cached}/${missing.length} fetched, ${worldWarmStatus.failed} unavailable; ${chunks.length - missing.length} already cached`);
}

const SECURITY_HEADERS = {
  "Cross-Origin-Opener-Policy": "same-origin",
  "Cross-Origin-Embedder-Policy": "require-corp",
  "Cross-Origin-Resource-Policy": "same-origin",
};
const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json",
  ".png": "image/png",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".glb": "model/gltf-binary",
  ".pk": "application/octet-stream",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webmanifest": "application/manifest+json",
};
const COMPRESSIBLE_TYPES = new Set([".html", ".js", ".css", ".json", ".svg", ".webmanifest"]);
let clientAssetAliasNames = new Set();
let clientAssetManifestMtime = -1;

export function isContentHashedAsset(pathname) {
  if (/^\/chunks\/[^/]+\.[0-9a-f]{8,}\.pk$/i.test(pathname)) return true;
  if (/^\/maps\/[^/]+\.[0-9a-f]{8,}\.png$/i.test(pathname)) return true;
  const base = path.basename(pathname);
  if (pathname.startsWith("/assets/") && readClientAssetAliasNames().has(base)) return true;
  if (/-\d+\.[^.]+$/.test(base)) return false;
  const opaque = /^([A-Za-z0-9_-]{8,12})\.[^/]+$/.exec(base);
  if (opaque && /[A-Z0-9_]/.test(opaque[1])) return true;
  const match = /-([A-Za-z0-9_-]{8,12})\.[^/]+$/.exec(base);
  return Boolean(match && /[A-Z0-9_]/.test(match[1]));
}

function readClientAssetAliasNames() {
  const manifestPath = path.join(root, "assets", "client-assets.json");
  let stat;
  try {
    stat = fs.statSync(manifestPath);
  } catch (error) {
    if (error.code === "ENOENT") return clientAssetAliasNames;
    throw error;
  }
  if (stat.mtimeMs !== clientAssetManifestMtime) {
    const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
    if (!manifest.aliases || typeof manifest.aliases !== "object" || Array.isArray(manifest.aliases)) {
      throw new Error("Invalid client asset manifest aliases.");
    }
    clientAssetAliasNames = new Set(Object.keys(manifest.aliases));
    clientAssetManifestMtime = stat.mtimeMs;
  }
  return clientAssetAliasNames;
}

function assetCacheControl(pathname, ext) {
  if (pathname === "/assets/main.js" || pathname === "/assets/game.js") {
    return "no-cache, no-store, must-revalidate";
  }
  if (isContentHashedAsset(pathname)) {
    return "public, max-age=31536000, immutable";
  }
  return ext === ".html" || ext === ".js" || ext === ".json"
    ? "no-cache, no-store, must-revalidate"
    : "public, max-age=3600";
}

function encodingQuality(req, encoding) {
  const entries = (req.headers["accept-encoding"] ?? "").split(",");
  let quality = 0;
  for (const entry of entries) {
    const [name, ...parameters] = entry.trim().toLowerCase().split(";");
    if (name !== encoding) continue;
    const q = parameters.find((parameter) => parameter.trim().startsWith("q="));
    const value = q ? Number(q.trim().slice(2)) : 1;
    if (Number.isFinite(value) && value >= 0 && value <= 1) quality = Math.max(quality, value);
  }
  return quality;
}

function compressionEncoding(req, ext) {
  if (!COMPRESSIBLE_TYPES.has(ext)) return null;
  const brotliQuality = encodingQuality(req, "br");
  const gzipQuality = encodingQuality(req, "gzip");
  if (brotliQuality > 0 && brotliQuality >= gzipQuality) return "br";
  if (gzipQuality > 0) return "gzip";
  return null;
}

function parseByteRange(rangeHeader, size) {
  if (!rangeHeader || size <= 0) return null;
  const match = /^bytes=(\d*)-(\d*)$/.exec(rangeHeader);
  if (!match || (!match[1] && !match[2])) return null;
  const start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]));
  const end = match[1]
    ? (match[2] ? Math.min(Number(match[2]), size - 1) : size - 1)
    : size - 1;
  if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || end < start || start >= size) {
    return null;
  }
  return { start, end };
}

function sendStaticResponse(req, res, { pathname, ext, size, modOverride, file, content }) {
  const contentType = MIME_TYPES[ext] ?? "application/octet-stream";
  const cacheControl = modOverride ? "no-cache, no-store, must-revalidate" : assetCacheControl(pathname, ext);
  const range = parseByteRange(req.headers.range, size);
  if (range) {
    const { start, end } = range;
    res.writeHead(206, {
      ...SECURITY_HEADERS,
      "content-type": contentType,
      "accept-ranges": "bytes",
      "cache-control": cacheControl,
      "content-range": `bytes ${start}-${end}/${size}`,
      "content-length": end - start + 1,
    });
    if (req.method === "HEAD") {
      res.end();
      return;
    }
    if (content) res.end(content.subarray(start, end + 1));
    else fs.createReadStream(file, { start, end }).pipe(res);
    return;
  }
  const encoding = compressionEncoding(req, ext);
  res.writeHead(200, {
    ...SECURITY_HEADERS,
    "content-type": contentType,
    "accept-ranges": "bytes",
    "cache-control": cacheControl,
    ...(COMPRESSIBLE_TYPES.has(ext) ? { vary: "Accept-Encoding" } : {}),
    ...(encoding ? { "content-encoding": encoding } : { "content-length": size }),
  });
  if (req.method === "HEAD") {
    res.end();
    return;
  }
  if (encoding === "br") {
    const source = content ? Readable.from([content]) : fs.createReadStream(file);
    source.pipe(createBrotliCompress({
      params: { [zlibConstants.BROTLI_PARAM_QUALITY]: 5 },
    })).pipe(res);
  } else if (encoding === "gzip") {
    const source = content ? Readable.from([content]) : fs.createReadStream(file);
    source.pipe(createGzip()).pipe(res);
  } else if (content) {
    res.end(content);
  } else {
    fs.createReadStream(file).pipe(res);
  }
}

export function safeStatic(req, res, { upstream = upstreamAsset } = {}) {
  const url = new URL(req.url, `http://${req.headers.host ?? "localhost"}`);
  let pathname = decodeURIComponent(url.pathname);
  if (pathname === "/" || pathname.endsWith("/")) pathname += "index.html";
  else if (pathname === "/wiki") pathname = "/wiki/index.html";
  if (pathname.startsWith("/pokeapi/")) {
    if (req.method !== "GET" && req.method !== "HEAD") {
      res.writeHead(405, { allow: "GET, HEAD" });
      res.end();
      return;
    }
    const request = pokeApiRequest(pathname);
    if (!request) {
      json(res, 404, { error: "not found" });
      return;
    }
    const file = path.join(root, "client-source", "pokeapi", request.commit, request.filename);
    const sendCsv = (content) => {
      if (!content) {
        json(res, 404, { error: "PokeAPI CSV not found" });
        return;
      }
      res.writeHead(200, {
        ...SECURITY_HEADERS,
        "content-type": "text/csv; charset=utf-8",
        "content-length": content.length,
        "cache-control": "public, max-age=31536000, immutable",
      });
      res.end(req.method === "HEAD" ? undefined : content);
    };
    fs.readFile(file, (error, content) => {
      if (!error) {
        sendCsv(content);
        return;
      }
      upstreamPokeApiAsset(pathname, file).then(sendCsv).catch((fetchError) => {
        console.warn(`[POKEAPI 502] ${pathname}: ${fetchError.message}`);
        json(res, 502, { error: "PokeAPI CSV upstream unavailable" });
      });
    });
    return;
  }
  let file = path.resolve(root, `.${pathname}`);
  if (!file.startsWith(root + path.sep) && file !== path.join(root, "index.html")) {
    json(res, 403, { error: "forbidden" });
    return;
  }
  const modOverride = resolveModOverride(pathname, root);
  if (modOverride) file = modOverride;
  if (pathname.startsWith("/maps/") && !fs.existsSync(file)) {
    const mapMatch = pathname.match(/^\/maps\/([^/]+)\.[0-9a-f]{8,}\.png$/i);
    if (mapMatch) {
      const unhashed = path.resolve(root, "maps", `${mapMatch[1]}.png`);
      if (unhashed.startsWith(path.join(root, "maps") + path.sep) && fs.existsSync(unhashed)) {
        file = unhashed;
      }
    }
  }
  if (pathname.startsWith("/chunks/")) {
    const chunkMatch = pathname.match(/^\/chunks\/([^/]+)\.[0-9a-f]{8,}\.pk$/i);
    if (chunkMatch) {
      const stable = path.resolve(root, "chunks", `${chunkMatch[1]}.pk`);
      if (stable.startsWith(path.join(root, "chunks") + path.sep) && fs.existsSync(stable)) {
        file = stable;
      }
    }
  }
  // Serve ROM source files directly (for local-rom-autoload)
  if (pathname.startsWith("/roms-source/")) {
    if (!canAccessLocalRomSource(req)) {
      json(res, 403, { error: "local ROM source is only available to localhost" });
      return;
    }
    fs.stat(file, (err, stat) => {
      if (err || !stat.isFile()) {
        json(res, 404, { error: "not found" });
        return;
      }
      res.writeHead(200, {
        ...SECURITY_HEADERS,
        "content-type": "application/octet-stream",
        "content-length": stat.size,
        "cache-control": "private, no-store",
      });
      fs.createReadStream(file).pipe(res);
    });
    return;
  }

  if (pathname === "/libarchive/worker-bundle.js") {
    const worker = path.join(root, "assets", "libarchive-worker-bundle.js");
    res.writeHead(200, { ...SECURITY_HEADERS, "content-type": "text/javascript; charset=utf-8" });
    fs.createReadStream(worker).pipe(res);
    return;
  }

  fs.stat(file, (err, stat) => {
    if ((err || !stat.isFile()) && !modOverride && pathname.startsWith("/assets/")) {
      const sourceFallback = path.resolve(root, "client-source", pathname.slice(1));
      if (sourceFallback.startsWith(path.join(root, "client-source", "assets") + path.sep) && fs.existsSync(sourceFallback) && fs.statSync(sourceFallback).isFile()) {
        file = sourceFallback;
        err = null;
        stat = fs.statSync(sourceFallback);
      }
    }
    if (err || !stat.isFile()) {
      if (
        pathname.startsWith("/assets/")
        || pathname.startsWith("/chunks/")
        || pathname.startsWith("/fonts/")
        || pathname.startsWith("/grounds/")
        || pathname.startsWith("/maps/")
        || pathname.startsWith("/media/")
        || /^\/wallpapers\/[A-Za-z0-9_-]+\.webp$/.test(pathname)
        || pathname.endsWith(".json")
      ) {
        const hashedAsset = pathname.startsWith("/assets/") && isContentHashedAsset(pathname);
        const upstreamFile = hashedAsset
          ? path.join(root, "client-source", pathname.slice(1))
          : file;
        upstream(pathname, upstreamFile).then((content) => {
          if (!content) {
            console.warn(`[ASSET 404] ${pathname}`);
            json(res, 404, { error: "asset not found" });
            return;
          }
          const ext = path.extname(pathname);
          sendStaticResponse(req, res, { pathname, ext, size: content.length, modOverride: false, content });
        }).catch(() => {
          console.warn(`[ASSET 502] upstream unavailable: ${pathname}`);
          json(res, 502, { error: "upstream asset unavailable" });
        });
        return;
      }
      console.warn(`[STATIC 404] ${pathname}`);
      json(res, 404, { error: "not found" });
      return;
    }
    const ext = path.extname(file);
    sendStaticResponse(req, res, { pathname, ext, size: stat.size, modOverride, file });
  });
}
