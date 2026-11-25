import { json, readJson } from "../utils.js";
import { safeStatic } from "../assets.js";
import { handleAuthRoutes } from "./auth.js";
import { handlePlayerRoutes } from "./player.js";
import { handleWorldRoutes } from "./world.js";
import { handleStaffRoutes } from "./staff.js";

export async function api(req, res, url) {
  const body = ["POST", "PUT", "PATCH", "DELETE"].includes(req.method) ? await readJson(req).catch(() => null) : null;
  if (body === null && ["POST", "PUT", "PATCH", "DELETE"].includes(req.method)) {
    json(res, 400, { reason: "invalid JSON" });
    return;
  }

  await handleAuthRoutes(req, res, url, body);
  if (res.writableEnded) return;

  await handlePlayerRoutes(req, res, url, body);
  if (res.writableEnded) return;

  await handleWorldRoutes(req, res, url, body);
  if (res.writableEnded) return;

  await handleStaffRoutes(req, res, url, body);
  if (res.writableEnded) return;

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
