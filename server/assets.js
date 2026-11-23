import fs from "node:fs";
import path from "node:path";
import { root } from "./config.js";
import { inflightAssets, worldWarmStatus } from "./state.js";
import { json } from "./utils.js";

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

export async function warmWorldChunks() {
  const mainFile = path.join(root, "assets", "main-DMtqJSTg.js");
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

export function safeStatic(req, res) {
  const url = new URL(req.url, `http://${req.headers.host ?? "localhost"}`);
  let pathname = decodeURIComponent(url.pathname);
  if (pathname === "/") pathname = "/index.html";
  const file = path.resolve(root, `.${pathname}`);
  if (!file.startsWith(root + path.sep) && file !== path.join(root, "index.html")) {
    json(res, 403, { error: "forbidden" });
    return;
  }
  // Serve ROM source files directly (for local-rom-autoload)
  if (pathname.startsWith("/roms-source/")) {
    fs.stat(file, (err, stat) => {
      if (err || !stat.isFile()) {
        json(res, 404, { error: "not found" });
        return;
      }
      res.writeHead(200, {
        ...SECURITY_HEADERS,
        "content-type": "application/octet-stream",
        "content-length": stat.size,
        "cache-control": "public, max-age=86400",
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
    if (err || !stat.isFile()) {
      if (pathname.startsWith("/assets/") || pathname.startsWith("/fonts/") || pathname.endsWith(".json")) {
        upstreamAsset(pathname, file).then((content) => {
          if (!content) {
            console.warn(`[ASSET 404] ${pathname}`);
            json(res, 404, { error: "asset not found" });
            return;
          }
          const ext = path.extname(pathname);
          const types = { ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json", ".woff": "font/woff", ".svg": "image/svg+xml" };
          res.writeHead(200, {
            ...SECURITY_HEADERS,
            "content-type": types[ext] ?? "application/octet-stream",
            "cache-control": (ext === ".html" || ext === ".js") ? "no-cache, no-store, must-revalidate" : "public, max-age=3600",
          });
          res.end(content);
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
    const types = {
      ".html": "text/html; charset=utf-8",
      ".js": "text/javascript; charset=utf-8",
      ".css": "text/css; charset=utf-8",
      ".json": "application/json",
      ".png": "image/png",
      ".svg": "image/svg+xml",
      ".woff": "font/woff",
      ".jpg": "image/jpeg",
      ".jpeg": "image/jpeg",
      ".webmanifest": "application/manifest+json",
    };
    const size = stat.size;
    const range = req.headers.range;
    const contentType = types[ext] ?? "application/octet-stream";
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
    res.writeHead(200, {
      ...SECURITY_HEADERS,
      "content-type": contentType,
      "accept-ranges": "bytes",
      "content-length": size,
      "cache-control": (ext === ".html" || ext === ".js") ? "no-cache, no-store, must-revalidate" : "public, max-age=3600",
    });
    fs.createReadStream(file).pipe(res);
  });
}
