import fs from "node:fs";
import path from "node:path";
import { Readable } from "node:stream";
import { createGzip } from "node:zlib";
import { root } from "./config.js";
import { inflightAssets, worldWarmStatus } from "./state.js";
import { json } from "./utils.js";
import { resolveModOverride } from "./mods.js";
import { canAccessLocalRomSource } from "./local-rom-access.js";

export function upstreamAsset(pathname, file) {
  const pending = inflightAssets.get(pathname);
  if (pending) return pending;
  const task = fetch(`https://pokem.onl${pathname}`, {
    headers: { "user-agent": "Mozilla/5.0" },
    signal: AbortSignal.timeout(30000),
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
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webmanifest": "application/manifest+json",
};
const COMPRESSIBLE_TYPES = new Set([".html", ".js", ".css", ".json", ".svg", ".webmanifest"]);

function isContentHashedAsset(pathname) {
  const base = path.basename(pathname);
  if (/-\d+\.[^.]+$/.test(base)) return false;
  const match = /-([A-Za-z0-9_-]{8,12})\.[^/]+$/.exec(base);
  return Boolean(match && /[A-Z0-9_]/.test(match[1]));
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

function acceptsGzip(req, ext) {
  if (!COMPRESSIBLE_TYPES.has(ext)) return false;
  return (req.headers["accept-encoding"] ?? "").split(",").some((value) => {
    const [encoding, ...parameters] = value.trim().toLowerCase().split(";");
    return encoding === "gzip" && !parameters.some((parameter) => /^q=0(?:\.0*)?$/.test(parameter.trim()));
  });
}

export function safeStatic(req, res) {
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
      if (pathname.startsWith("/assets/") || pathname.startsWith("/fonts/") || pathname.startsWith("/maps/") || /^\/wallpapers\/[A-Za-z0-9_-]+\.webp$/.test(pathname) || pathname.endsWith(".json")) {
        const hashedAsset = pathname.startsWith("/assets/")
          && !/-\d+\.[^.]+$/.test(path.basename(pathname))
          && /-[A-Za-z0-9_-]{8}\.[^.]+$/.test(path.basename(pathname))
          && /[A-Z0-9_]/.test(path.basename(pathname).match(/-([A-Za-z0-9_-]{8})\.[^.]+$/)?.[1] ?? "");
        const upstreamFile = hashedAsset
          ? path.join(root, "client-source", pathname.slice(1))
          : file;
        upstreamAsset(pathname, upstreamFile).then((content) => {
          if (!content) {
            console.warn(`[ASSET 404] ${pathname}`);
            json(res, 404, { error: "asset not found" });
            return;
          }
          const ext = path.extname(pathname);
          const gzip = acceptsGzip(req, ext);
          res.writeHead(200, {
            ...SECURITY_HEADERS,
            "content-type": MIME_TYPES[ext] ?? "application/octet-stream",
            "cache-control": assetCacheControl(pathname, ext),
            ...(COMPRESSIBLE_TYPES.has(ext) ? { vary: "Accept-Encoding" } : {}),
            ...(gzip ? { "content-encoding": "gzip" } : {}),
          });
          if (gzip) Readable.from([content]).pipe(createGzip()).pipe(res);
          else res.end(content);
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
    const size = stat.size;
    const range = req.headers.range;
    const contentType = MIME_TYPES[ext] ?? "application/octet-stream";
    if (range) {
      const match = /^bytes=(\d*)-(\d*)$/.exec(range);
      if (match) {
        const start = match[1] ? Number(match[1]) : 0;
        const end = match[2] ? Math.min(Number(match[2]), size - 1) : size - 1;
        if (Number.isFinite(start) && Number.isFinite(end) && start >= 0 && end >= start && start < size) {
          res.writeHead(206, {
            ...SECURITY_HEADERS,
            "content-type": contentType,
            "accept-ranges": "bytes",
            "content-range": `bytes ${start}-${end}/${size}`,
            "content-length": end - start + 1,
          });
          fs.createReadStream(file, { start, end }).pipe(res);
          return;
        }
      }
    }
    const gzip = acceptsGzip(req, ext);
    res.writeHead(200, {
      ...SECURITY_HEADERS,
      "content-type": contentType,
      "accept-ranges": "bytes",
      "cache-control": modOverride ? "no-cache, no-store, must-revalidate" : assetCacheControl(pathname, ext),
      ...(COMPRESSIBLE_TYPES.has(ext) ? { vary: "Accept-Encoding" } : {}),
      ...(gzip ? { "content-encoding": "gzip" } : { "content-length": size }),
    });
    const stream = fs.createReadStream(file);
    if (gzip) stream.pipe(createGzip()).pipe(res);
    else stream.pipe(res);
  });
}
