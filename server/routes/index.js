import fs from "node:fs";
import path from "node:path";
import { root } from "../config.js";
import { json, readJson, readRawBuffer } from "../utils.js";
import { safeStatic, upstreamAsset } from "../assets.js";
import { handleAuthRoutes } from "./auth.js";
import { handlePlayerRoutes } from "./player.js";
import { handleWorldRoutes } from "./world.js";
import { handleStaffRoutes } from "./staff.js";
import { handleProviderRoutes } from "./providers.js";

export async function api(req, res, url) {
  let body = null;
  if (url.pathname === "/api/party-card" && req.method === "POST") {
    body = await readRawBuffer(req, 2_000_000).catch(() => null);
    if (!body) {
      json(res, 400, { reason: "invalid image body" });
      return;
    }
  } else if (["POST", "PUT", "PATCH", "DELETE"].includes(req.method)) {
    body = await readJson(req).catch(() => null);
    if (body === null) {
      json(res, 400, { reason: "invalid JSON" });
      return;
    }
  }

  if (await handleAuthRoutes(req, res, url, body) || res.writableEnded) return;

  if (await handlePlayerRoutes(req, res, url, body) || res.writableEnded) return;

  if (await handleWorldRoutes(req, res, url, body) || res.writableEnded) return;

  if (handleProviderRoutes(req, res, url) || res.writableEnded) return;

  if (await handleStaffRoutes(req, res, url, body) || res.writableEnded) return;

  if (url.pathname.startsWith("/api/")) {
    console.warn(`[HTTP UNHANDLED] ${req.method} ${url.pathname}${url.search || ""}`, body ? JSON.stringify(body) : "");
    json(res, 404, { error: "not found" });
    return;
  }
  console.warn(`[HTTP 404] ${req.method} ${url.pathname}`);
  json(res, 404, { error: "not found" });
}

export const requestListener = (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host ?? "localhost"}`);
  if (url.pathname === "/changelog.json" && req.method === "GET") {
    const changelogFile = path.join(root, "changelog.json");
    if (fs.existsSync(changelogFile)) {
      res.writeHead(200, {
        "content-type": "application/json",
        "cache-control": "no-cache",
      });
      fs.createReadStream(changelogFile).pipe(res);
      return;
    }
    upstreamAsset("/changelog.json", changelogFile).then((content) => {
      if (content) {
        res.writeHead(200, { "content-type": "application/json", "cache-control": "no-cache" });
        res.end(content);
        return;
      }
      json(res, 200, {
        versions: [
          {
            version: "1.0.0",
            date: "2026-11-22",
            changes: [
              "Local pokem-compatible server online",
              "Multiplayer presence and chat active",
              "Full client protocol compatibility"
            ]
          }
        ]
      });
    }).catch(() => {
      json(res, 200, { versions: [] });
    });
    return;
  }
  if (url.pathname.startsWith("/api/") || url.pathname === "/api") {
    api(req, res, url).catch((e) => {
      console.error(`[HTTP 500] ${req.method} ${url.pathname} Error:`, e);
      if (!res.writableEnded) {
        json(res, 500, { reason: e.message });
      }
    });
  } else {
    safeStatic(req, res);
  }
};
