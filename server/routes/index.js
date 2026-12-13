import fs from "node:fs";
import path from "node:path";
import { root } from "../config.js";
import { auth, isStaff, json, readJson, readRawBuffer } from "../utils.js";
import { safeStatic, upstreamAsset } from "../assets.js";
import { getMaintenanceState, setMaintenanceLock, clearMaintenanceLock } from "../maintenance-mode.js";
import { canAccessLocalRomSource } from "../local-rom-access.js";
import { renderMaintenancePage } from "../../maintenance/render.js";
import { handleAuthRoutes } from "./auth.js";
import { handlePlayerRoutes } from "./player.js";
import { handleWorldRoutes } from "./world.js";
import { handleStaffRoutes } from "./staff.js";
import { handleProviderRoutes } from "./providers.js";
import { handleJoinRoute } from "./join.js";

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

  if (handleJoinRoute(req, res, url) || res.writableEnded) return;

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

const MAINTENANCE_PASSTHROUGH_PATHS = new Set([
  "/maintenance/workshop.jpg",
  "/favicon.svg",
  "/favicon-32.png",
  "/apple-touch-icon.png",
]);

function sendMaintenanceHtml(res, method, state, statusCode = 503) {
  const html = renderMaintenancePage(state, root);
  res.writeHead(statusCode, {
    "content-type": "text/html; charset=utf-8",
    "cache-control": "no-store, no-cache, must-revalidate",
    "retry-after": "10",
  });
  res.end(method === "HEAD" ? undefined : html);
}

function prefersHtml(req, pathname) {
  if (pathname === "/" || pathname === "/index.html" || pathname === "/maintenance" || pathname === "/maintenance/") {
    return true;
  }
  if (pathname.startsWith("/api/") || pathname.startsWith("/assets/") || pathname.startsWith("/fonts/") || pathname.startsWith("/mods/") || pathname.startsWith("/pokeapi/")) {
    return false;
  }
  const accept = String(req.headers.accept ?? "").toLowerCase();
  return accept.includes("text/html");
}

export const requestListener = (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host ?? "localhost"}`);

  if (url.pathname === "/api/maintenance") {
    if (req.method === "GET") {
      res.setHeader("cache-control", "no-store");
      json(res, 200, getMaintenanceState(root));
      return;
    }
    if (req.method === "POST") {
      const account = auth(req);
      const isAuthorized = canAccessLocalRomSource(req) || (account && isStaff(account.username));
      if (!isAuthorized) {
        json(res, account ? 403 : 401, { reason: account ? "staff required" : "login required" });
        return;
      }
      readJson(req).then((body) => {
        if (body === null) {
          json(res, 400, { reason: "invalid JSON" });
          return;
        }
        if (body?.active === false) {
          clearMaintenanceLock(root, { onlyAuto: false });
        } else {
          setMaintenanceLock(root, {
            manual: true,
            reason: typeof body?.reason === "string" ? body.reason : undefined,
            reasonEn: typeof body?.reasonEn === "string" ? body.reasonEn : undefined,
            step: typeof body?.step === "string" ? body.step : undefined,
            progress: body?.progress,
          });
        }
        json(res, 200, getMaintenanceState(root));
      }).catch(() => json(res, 400, { reason: "invalid JSON" }));
      return;
    }
  }

  if ((url.pathname === "/maintenance" || url.pathname === "/maintenance/") && (req.method === "GET" || req.method === "HEAD")) {
    const state = getMaintenanceState(root);
    const statusCode = state.active && url.searchParams.get("preview") !== "1" ? 503 : 200;
    sendMaintenanceHtml(res, req.method, state, statusCode);
    return;
  }

  const maintenanceState = getMaintenanceState(root);
  if (maintenanceState.active) {
    const bypass = url.pathname === "/api/stats"
      || MAINTENANCE_PASSTHROUGH_PATHS.has(url.pathname);
    if (!bypass) {
      if (prefersHtml(req, url.pathname) && (req.method === "GET" || req.method === "HEAD")) {
        sendMaintenanceHtml(res, req.method, maintenanceState, 503);
        return;
      }
      res.writeHead(503, {
        "content-type": "application/json; charset=utf-8",
        "cache-control": "no-store, no-cache, must-revalidate",
        "retry-after": "10",
      });
      res.end(req.method === "HEAD" ? undefined : JSON.stringify({
        error: "maintenance",
        reason: maintenanceState.reason,
        step: maintenanceState.step,
      }));
      return;
    }
  }

  const changelogMatch = req.method === "GET" ? url.pathname.match(/^\/changelog(?:\.([a-z-]+))?\.json$/) : null;
  if (changelogMatch) {
    const lang = changelogMatch[1];
    const targetName = lang && lang !== "hu" ? `changelog.${lang}.json` : "changelog.json";
    const changelogFile = path.join(root, targetName);
    const fallbackFile = path.join(root, "changelog.json");
    const sendChangelogFile = (file) => {
      res.writeHead(200, {
        "content-type": "application/json",
        "cache-control": "no-cache",
      });
      fs.createReadStream(file).pipe(res);
    };
    if (fs.existsSync(changelogFile)) {
      sendChangelogFile(changelogFile);
      return;
    }
    upstreamAsset(`/${targetName}`, changelogFile).then((content) => {
      if (content) {
        res.writeHead(200, { "content-type": "application/json", "cache-control": "no-cache" });
        res.end(content);
        return;
      }
      if (fs.existsSync(fallbackFile)) {
        sendChangelogFile(fallbackFile);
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
      if (fs.existsSync(fallbackFile)) {
        sendChangelogFile(fallbackFile);
        return;
      }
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
