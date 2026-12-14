import { users, tokens, accountCreationAttempts, regionWeather, weatherFamilies, worldEvents, staffLog, saveMap, userBlocks } from "./state.js";
import { GAME_EPOCH, GAME_DAY_MS, GAME_SEASON_MS, GAME_SEASONS } from "./config.js";
import { broadcastToRoom } from "./rooms.js";

const weatherCycle = ["clear", "rain", "sun", "fog"];
export const WEATHER_CYCLE_MS = 5 * 60_000;

export function getScheduledWeather(now = Date.now()) {
  const slot = Math.floor((now - GAME_EPOCH) / WEATHER_CYCLE_MS);
  const index = ((slot % weatherCycle.length) + weatherCycle.length) % weatherCycle.length;
  return weatherCycle[index];
}

export function json(res, status, value) {
  res.writeHead(status, {
    "content-type": "application/json",
    "cache-control": "no-store",
    "Cross-Origin-Opener-Policy": "same-origin",
    "Cross-Origin-Embedder-Policy": "require-corp",
    "Cross-Origin-Resource-Policy": "same-origin",
  });
  res.end(JSON.stringify(value));
}

export function readJson(req) {
  return new Promise((resolve, reject) => {
    let data = "";
    req.on("data", (chunk) => {
      data += chunk;
      if (data.length > 5_000_000) {
        reject(new Error("body too large"));
        req.destroy();
      }
    });
    req.on("end", () => {
      try { resolve(data ? JSON.parse(data) : {}); }
      catch (e) { reject(e); }
    });
  });
}

export function readRawBuffer(req, maxBytes = 2_000_000) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on("data", (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        reject(new Error("body too large"));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

export function extractWsToken(req) {
  const proto = req.headers["sec-websocket-protocol"];
  const key = Array.isArray(proto)
    ? proto.find((x) => x.startsWith("key."))
    : String(proto ?? "").split(",").map((x) => x.trim()).find((x) => x.startsWith("key."));
  return key?.slice(4) ?? "";
}

export function auth(req) {
  const value = req.headers.authorization ?? "";
  const token = value.startsWith("Bearer ") ? value.slice(7) : "";
  return tokens.get(token) ?? null;
}

export function hasBlockedUser(blockedBy, sender) {
  const blockedByKey = String(blockedBy ?? "").trim().toLowerCase();
  const senderKey = String(sender ?? "").trim().toLowerCase();
  if (!blockedByKey || !senderKey) return false;
  const blocks = userBlocks.get(blockedByKey);
  if (!Array.isArray(blocks)) return false;
  return blocks.some((entry) => {
    const user = typeof entry === "string" ? entry : entry?.user;
    return typeof user === "string" && user.trim().toLowerCase() === senderKey;
  });
}

export function allowAccountCreation(req, res) {
  const ip = req.socket.remoteAddress || "local";
  const now = Date.now();
  const attempts = accountCreationAttempts.get(ip) || { count: 0, resetAt: now + 60000 };
  if (now > attempts.resetAt) {
    attempts.count = 0;
    attempts.resetAt = now + 60000;
  }
  if (attempts.count >= 5) {
    json(res, 429, { reason: "Too many account creation attempts. Try again in a minute." });
    return false;
  }
  attempts.count++;
  accountCreationAttempts.set(ip, attempts);
  return true;
}

export function getUserRoles(username) {
  const lower = String(username || "").toLowerCase();
  const user = users.get(lower);
  return Array.isArray(user?.roles) ? user.roles : ["player"];
}

export function isStaff(usernameOrAccount) {
  const username = typeof usernameOrAccount === "string" ? usernameOrAccount : usernameOrAccount?.username;
  if (!username) return false;
  const roles = getUserRoles(username);
  return roles.some(r => ["admin", "mod", "gm", "editor", "cm"].includes(r));
}

export function appendStaffLog(by, op, target, detail = "") {
  const saved = staffLog.get("entries");
  const entries = Array.isArray(saved) ? saved : [];
  const entry = {
    by: String(by || "staff"),
    op: String(op || ""),
    target: String(target || ""),
    detail: String(detail || "").slice(0, 300),
    at: Date.now(),
  };
  staffLog.set("entries", [entry, ...entries].slice(0, 500));
  saveMap("staff-log", staffLog);
}

export function getStaffBadge(roles) {
  if (!Array.isArray(roles)) return undefined;
  if (roles.includes("admin")) return "admin";
  if (roles.includes("mod") || roles.includes("gm")) return "gm";
  if (roles.includes("cm")) return "cm";
  return undefined;
}

export function weatherValue(sky) {
  if (Array.isArray(sky) && Number.isInteger(sky[0]) && Number.isInteger(sky[1])) {
    return [sky[0], sky[1]];
  }
  const family = weatherFamilies.get(String(sky ?? "clear").toLowerCase());
  return family === undefined ? [0, 0] : [family, family === 0 ? 0 : 1];
}

export function getWeather(region) {
  if (!regionWeather.has(region)) {
    return weatherValue(getScheduledWeather());
  }
  return [...regionWeather.get(region)];
}

export function setWeather(region, sky) {
  const value = weatherValue(sky);
  regionWeather.set(region, value);
  broadcastToRoom(region, { t: "sky", sky: [...value] });
}

export function calendarEvents(now = Date.now()) {
  const seasonCycle = Math.floor((now - GAME_EPOCH) / GAME_SEASON_MS);
  const seasonIndex = ((seasonCycle % GAME_SEASONS.length) + GAME_SEASONS.length) % GAME_SEASONS.length;
  const season = GAME_SEASONS[seasonIndex];
  const seasonStarts = GAME_EPOCH + seasonCycle * GAME_SEASON_MS;
  const configured = [...worldEvents.values()]
    .filter((event) => event.title && Number.isFinite(event.starts) && Number.isFinite(event.ends) && event.ends > now && ["active", "scheduled"].includes(event.state))
    .map(({ id, title, text, starts, ends }) => ({ id, title, text, starts, ends }));

  return [
    {
      id: "welcome_festival",
      title: "Trainer Welcome Festival",
      text: "Double EXP and friendly battles across all regions!",
      starts: now - 3600_000,
      ends: now + 86400_000 * 365,
    },
    {
      id: `season_${season.toLowerCase()}_migration`,
      title: `${season} Pokemon Migration`,
      text: `Wild encounter weights favor ${season.toLowerCase()} species this season; active species also shift with the shared day-night clock.`,
      starts: seasonStarts,
      ends: seasonStarts + GAME_SEASON_MS,
    },
    ...configured,
  ];
}

/** Extract unique earned badge IDs from both `progress.badges` and `progress.flags` (`badge.<id>`). */
export function extractBadgeIds(progress) {
  if (!progress || typeof progress !== "object") return [];
  const rawBadges = Array.isArray(progress.badges) ? progress.badges : [];
  const rawFlags = Array.isArray(progress.flags) ? progress.flags : [];
  const result = new Set();
  for (const b of rawBadges) {
    if (typeof b === "string" && /^[a-z0-9_.-]+$/i.test(b)) result.add(b);
  }
  for (const f of rawFlags) {
    if (typeof f === "string" && f.startsWith("badge.")) {
      const id = f.slice(6);
      if (/^[a-z0-9_.-]+$/i.test(id)) result.add(id);
    }
  }
  return [...result].slice(0, 160);
}
