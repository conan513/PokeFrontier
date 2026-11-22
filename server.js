import http from "node:http";
import https from "node:https";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { WebSocketServer, WebSocket } from "ws";
import { SqliteStore } from "./sqlite-store.mjs";

const port = Number(process.env.PORT ?? 8090);
const host = process.env.HOST ?? "0.0.0.0";
const root = process.cwd();

const dataDir = path.join(root, "data");
fs.mkdirSync(dataDir, { recursive: true });

const sqlite = new SqliteStore(dataDir);

function loadMap(name) {
  try {
    const sqliteValue = sqlite.get(name);
    if (sqliteValue) return new Map(Object.entries(sqliteValue));
  } catch { }
  const file = path.join(dataDir, `${name}.json`);
  if (!fs.existsSync(file)) return new Map();
  try { return new Map(Object.entries(JSON.parse(fs.readFileSync(file, "utf8")))); }
  catch { return new Map(); }
}

function saveMap(name, map) {
  sqlite.set(name, Object.fromEntries(map));
}

const users = loadMap("users");
const characters = loadMap("characters");
const saves = loadMap("saves");
const worldEdits = loadMap("world-edits");
const rooms = new Map();
const tokens = new Map();
const pendingDuels = new Map();
const pendingPartyInvites = new Map();
const pendingSocialInvites = new Map();
const inflightAssets = new Map();
const worldWarmStatus = { total: 0, cached: 0, failed: 0, done: false };
const quests = loadMap("quests");
const npcState = loadMap("npc-state");
const parties = loadMap("parties");
const battles = loadMap("battles");
const trades = loadMap("trades");
const friends = loadMap("friends");
const guilds = loadMap("guilds");
const guildInvites = loadMap("guild-invites");
const mounts = loadMap("mounts");
const gymState = loadMap("gym-state");
const economy = loadMap("economy");
const worldEvents = loadMap("world-events");
const accountBoxes = loadMap("account-boxes");
const stalls = loadMap("stalls");
const roomPiles = loadMap("piles");
const playerMarks = loadMap("marks");
const regionMarks = new Map(); // regionKey -> Map(flag -> { ms, expireAt })

function getRegionMarks(region) {
  const map = regionMarks.get(region);
  if (!map) return [];
  const now = Date.now();
  const list = [];
  for (const [flag, info] of map.entries()) {
    if (info.expireAt > 0 && info.expireAt <= now) {
      map.delete(flag);
      continue;
    }
    const rem = info.expireAt > 0 ? Math.max(0, info.expireAt - now) : (info.ms || 0);
    list.push([flag, rem]);
  }
  return list;
}

function getPlayerInitialMarks(charId, region) {
  const regMarks = getRegionMarks(region);
  const regSet = new Set(regMarks.map(([f]) => f));
  const pMarks = playerMarks.get(charId) ?? [];
  const res = [...regMarks];
  for (const m of pMarks) {
    const flag = Array.isArray(m) ? m[0] : m;
    const ms = Array.isArray(m) ? (m[1] || 0) : 0;
    if (typeof flag === "string" && !regSet.has(flag)) {
      res.push([flag, ms]);
    }
  }
  return res;
}

const activeDigHits = new Map(); // siteId -> { hits: number, by: string }
const regionDigSites = new Map(); // regionKey -> Map(siteId -> { backAt: number, by: string|null })

function getActiveDigSites(region) {
  const map = regionDigSites.get(region);
  if (!map) return [];
  const now = Date.now();
  const list = [];
  for (const [id, info] of map.entries()) {
    if (info.backAt > 0 && info.backAt <= now) {
      map.delete(id);
      continue;
    }
    const rem = info.backAt > 0 ? Math.max(0, info.backAt - now) : 0;
    list.push([id, rem, info.by]);
  }
  return list;
}

function getDigSiteKind(siteId) {
  if (typeof siteId !== "string" || !siteId) return "dig";
  const first = siteId[0].toLowerCase();
  if (first === "w") return "chop";
  if (first === "q") return "quarry";
  if (first === "e") return "excavate";
  if (first === "k") return "smash";
  if (first === "d") return "dig";

  const lower = siteId.toLowerCase();
  if (lower.includes("tree") || lower.includes("chop") || lower.includes("wood")) return "chop";
  if (lower.includes("quarry") || lower.includes("rock")) return "quarry";
  if (lower.includes("excavate") || lower.includes("boulder")) return "excavate";
  if (lower.includes("smash") || lower.includes("cracked")) return "smash";
  return "dig";
}

function pickDigLoot(siteId) {
  const kind = getDigSiteKind(siteId);

  let pool;
  if (kind === "chop") {
    pool = [
      { item: "log", weight: 45, min: 1, max: 2 },
      { item: "stick", weight: 20, min: 1, max: 3 },
      {
        items: [
          "oranBerry", "pechaBerry", "cheriBerry", "rawstBerry",
          "aspearBerry", "leppaBerry", "sitrusBerry", "lumBerry",
        ],
        weight: 18,
        min: 1,
        max: 2,
      },
      { item: "tinyMushroom", weight: 7, min: 1, max: 1 },
      { item: "bigMushroom", weight: 4, min: 1, max: 1 },
      { item: "miracleSeed", weight: 4, min: 1, max: 1 },
      { item: "silverPowder", weight: 2, min: 1, max: 1 },
    ];
  } else if (kind === "quarry") {
    pool = [
      { item: "stone", weight: 45, min: 1, max: 2 },
      { item: "hardStone", weight: 14, min: 1, max: 1 },
      { item: "softSand", weight: 10, min: 1, max: 2 },
      { items: ["redShard", "blueShard", "yellowShard", "greenShard"], weight: 10, min: 1, max: 1 },
      { items: ["fireStone", "waterStone", "thunderStone", "leafStone", "moonStone", "sunStone"], weight: 8, min: 1, max: 1 },
      { items: ["dampRock", "heatRock", "smoothRock", "icyRock"], weight: 4, min: 1, max: 1 },
      { item: "stardust", weight: 4, min: 1, max: 1 },
      { item: "starPiece", weight: 2, min: 1, max: 1 },
      { item: "revive", weight: 2, min: 1, max: 1 },
      { items: ["helixFossil_1", "domeFossil_1", "oldAmber_1"], weight: 1, min: 1, max: 1 },
    ];
  } else if (kind === "excavate") {
    pool = [
      {
        items: [
          "helixFossil_1", "domeFossil_1", "oldAmber_1", "rootFossil_1", "clawFossil_1", "skullFossil_1", "armorFossil_1",
          "helixFossil_2", "domeFossil_2", "oldAmber_2", "rootFossil_2", "clawFossil_2", "skullFossil_2", "armorFossil_2",
        ],
        weight: 35,
        min: 1,
        max: 1,
      },
      {
        items: [
          "helixFossil_3", "domeFossil_3", "oldAmber_3", "rootFossil_3", "clawFossil_3", "skullFossil_3", "armorFossil_3",
        ],
        weight: 15,
        min: 1,
        max: 1,
      },
      {
        items: [
          "dracoPlate", "dreadPlate", "earthPlate", "fistPlate", "flamePlate", "iciclePlate", "insectPlate", "ironPlate",
          "meadowPlate", "mindPlate", "pixiePlate", "skyPlate", "splashPlate", "spookyPlate", "stonePlate", "toxicPlate", "zapPlate",
        ],
        weight: 20,
        min: 1,
        max: 1,
      },
      { item: "rareBone", weight: 10, min: 1, max: 1 },
      { item: "nugget", weight: 8, min: 1, max: 1 },
      { item: "starPiece", weight: 7, min: 1, max: 1 },
      { item: "stone", weight: 5, min: 2, max: 4 },
    ];
  } else if (kind === "smash") {
    pool = [
      { item: "stone", weight: 35, min: 1, max: 2 },
      { item: "hardStone", weight: 18, min: 1, max: 1 },
      { item: "softSand", weight: 12, min: 1, max: 2 },
      { item: "stardust", weight: 10, min: 1, max: 1 },
      { item: "starPiece", weight: 5, min: 1, max: 1 },
      { item: "revive", weight: 5, min: 1, max: 1 },
      { items: ["duskStone", "dawnStone", "ovalStone", "everstone"], weight: 7, min: 1, max: 1 },
      {
        items: ["helixFossil_1", "domeFossil_1", "oldAmber_1", "rootFossil_1", "clawFossil_1", "skullFossil_1", "armorFossil_1"],
        weight: 8,
        min: 1,
        max: 1,
      },
    ];
  } else {
    // dig
    pool = [
      { item: "softSand", weight: 25, min: 1, max: 2 },
      { item: "stardust", weight: 20, min: 1, max: 1 },
      { item: "stone", weight: 15, min: 1, max: 2 },
      { item: "heartScale", weight: 12, min: 1, max: 1 },
      { item: "pearl", weight: 8, min: 1, max: 1 },
      { item: "starPiece", weight: 6, min: 1, max: 1 },
      { item: "revive", weight: 5, min: 1, max: 1 },
      { item: "bigPearl", weight: 4, min: 1, max: 1 },
      { item: "rareBone", weight: 3, min: 1, max: 1 },
      { item: "nugget", weight: 2, min: 1, max: 1 },
    ];
  }

  const totalWeight = pool.reduce((sum, entry) => sum + entry.weight, 0);
  let r = Math.random() * totalWeight;
  let selected = pool[0];
  for (const entry of pool) {
    if (r < entry.weight) {
      selected = entry;
      break;
    }
    r -= entry.weight;
  }

  const item = selected.items
    ? selected.items[Math.floor(Math.random() * selected.items.length)]
    : selected.item;
  const min = selected.min || 1;
  const max = selected.max || 1;
  const count = min === max ? min : Math.floor(Math.random() * (max - min + 1)) + min;

  return { item, count, kind };
}
const cosmetics = loadMap("cosmetics");
const cosmeticsDrafts = loadMap("cosmetics-drafts");
const editDrafts = loadMap("edit-drafts");
const rewardPoints = loadMap("rp");
const reports = loadMap("reports");
const letters = loadMap("letters");
const safetyRules = loadMap("safety");
const charWardrobes = loadMap("char-wardrobes");
const homeLeases = loadMap("home-leases");
const homeLayouts = loadMap("home-layouts");
const homeStations = loadMap("home-stations");
const charQuests = loadMap("char-quests");

function formatQuestList(list) {
  if (!Array.isArray(list)) return [];
  return list.map(item => {
    if (Array.isArray(item)) return item;
    const q = item.quest || "";
    const stage = item.stage || "done";
    const chose = Array.isArray(item.chose) ? item.chose : Object.entries(item.chose || {});
    const parts = item.parts || item.done || [];
    const lv = item.level || item.lv || 0;
    return [q, stage, chose, parts, lv];
  });
}

function formatQuestUnlocks(unlocks) {
  if (!Array.isArray(unlocks)) return [];
  return unlocks.map(u => {
    if (Array.isArray(u)) return u;
    if (typeof u === "string" && u.includes(".")) {
      const idx = u.indexOf(".");
      return [u.slice(0, idx), u.slice(idx + 1)];
    }
    return [String(u), "1"];
  });
}

// Normalize any existing quest records in database
for (const [cId, qs] of charQuests.entries()) {
  if (qs) {
    if (Array.isArray(qs.list)) qs.list = formatQuestList(qs.list);
    if (Array.isArray(qs.unlocks)) qs.unlocks = formatQuestUnlocks(qs.unlocks);
  }
}
saveMap("char-quests", charQuests);
const charFactions = loadMap("char-factions");
const daycareState = loadMap("daycare-state");
const activeTrades = new Map();
const mutedUsers = new Map();
const loginAttempts = new Map();
const accountCreationAttempts = new Map();
const activeNpcLocks = new Map();

let itemSaleData = {};
try {
  const itemSaleFile = path.join(dataDir, "item-sale.json");
  if (fs.existsSync(itemSaleFile)) {
    itemSaleData = JSON.parse(fs.readFileSync(itemSaleFile, "utf8"));
  }
} catch { }

let gameCornerData = {};
try {
  const gcFile = path.join(dataDir, "gamecorner-prizes.json");
  if (fs.existsSync(gcFile)) {
    gameCornerData = JSON.parse(fs.readFileSync(gcFile, "utf8"));
  }
} catch { }

let wardrobeData = {};
try {
  const wFile = path.join(dataDir, "wardrobe.json");
  if (fs.existsSync(wFile)) {
    wardrobeData = JSON.parse(fs.readFileSync(wFile, "utf8"));
  }
} catch { }

function getUserRoles(username) {
  const lower = String(username || "").toLowerCase();
  const user = users.get(lower);
  return Array.isArray(user?.roles) ? user.roles : ["player"];
}

function isStaff(usernameOrAccount) {
  const username = typeof usernameOrAccount === "string" ? usernameOrAccount : usernameOrAccount?.username;
  if (!username) return false;
  const roles = getUserRoles(username);
  return roles.some(r => ["admin", "mod", "gm", "editor", "cm"].includes(r));
}

function getStaffBadge(roles) {
  if (!Array.isArray(roles)) return undefined;
  if (roles.includes("admin")) return "admin";
  if (roles.includes("mod") || roles.includes("gm")) return "gm";
  if (roles.includes("cm")) return "cm";
  return undefined;
}

function broadcastToRoom(place, payload) {
  const jsonStr = JSON.stringify(payload);
  for (const [roomKey, r] of rooms) {
    if (roomKey.startsWith(place + ":")) {
      for (const [, p] of r) {
        if (p.ws.readyState === WebSocket.OPEN) {
          p.ws.send(jsonStr);
        }
      }
    }
  }
}

function notifyPlayer(charIdOrUser, payload) {
  const jsonStr = JSON.stringify(payload);
  const targetLower = String(charIdOrUser || "").toLowerCase();
  for (const [, r] of rooms) {
    for (const [, p] of r) {
      if (p.char?.id?.toLowerCase() === targetLower || p.char?.user?.toLowerCase() === targetLower) {
        if (p.ws.readyState === WebSocket.OPEN) {
          p.ws.send(jsonStr);
        }
      }
    }
  }
}

function findActiveTrade(playerId) {
  for (const [tradeId, trade] of activeTrades) {
    if (trade.p1.id === playerId || trade.p2.id === playerId) {
      const me = trade.p1.id === playerId ? trade.p1 : trade.p2;
      const other = trade.p1.id === playerId ? trade.p2 : trade.p1;
      return { trade, me, other };
    }
  }
  return null;
}

const activeDuels = new Map();
const matchmakingQueue = new Map();
const sbases = loadMap("sbases");
const tales = loadMap("tales");
const boards = loadMap("boards");
const activeParties = new Map();
const regionWeather = new Map();
const weatherFamilies = new Map([
  ["clear", 0],
  ["cloud", 1],
  ["fog", 2],
  ["rain", 3],
  ["sun", 4],
  ["sand", 5],
  ["ash", 6],
  ["snow", 7],
]);

function weatherValue(sky) {
  if (Array.isArray(sky) && Number.isInteger(sky[0]) && Number.isInteger(sky[1])) {
    return [sky[0], sky[1]];
  }
  const family = weatherFamilies.get(String(sky ?? "clear").toLowerCase());
  return family === undefined ? [0, 0] : [family, family === 0 ? 0 : 1];
}

function getWeather(region) {
  if (!regionWeather.has(region)) {
    regionWeather.set(region, [0, 0]);
  }
  return [...regionWeather.get(region)];
}

function setWeather(region, sky) {
  const value = weatherValue(sky);
  regionWeather.set(region, value);
  broadcastToRoom(region, { t: "sky", sky: [...value] });
}

const GAME_EPOCH = Date.UTC(2026, 0, 1);
const GAME_DAY_MS = 30 * 60_000;
const GAME_SEASON_MS = 28 * GAME_DAY_MS;
const GAME_SEASONS = ["Spring", "Summer", "Autumn", "Winter"];

function calendarEvents(now = Date.now()) {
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

function findActiveParty(playerId) {
  for (const [partyId, party] of activeParties) {
    if (party.members.some(m => m.id === playerId)) {
      return party;
    }
  }
  return null;
}

function broadcastPartyState(party) {
  const publicMembers = party.members.map(m => ({
    id: m.id,
    name: m.name,
    user: m.user,
    place: m.place,
  }));
  const payload = JSON.stringify({
    t: "party",
    op: "state",
    leader: party.leader,
    members: publicMembers,
  });
  for (const m of party.members) {
    if (m.ws.readyState === WebSocket.OPEN) {
      m.ws.send(payload);
    }
  }
}

function findActiveDuel(playerId) {
  for (const [duelId, duel] of activeDuels) {
    if (duel.p1.id === playerId || duel.p2.id === playerId) {
      const me = duel.p1.id === playerId ? duel.p1 : duel.p2;
      const foe = duel.p1.id === playerId ? duel.p2 : duel.p1;
      return { duel, me, foe };
    }
  }
  return null;
}
const battleMoves = new Map([
  ["Cosmic Power", { power: 0, category: "status" }],
  ["AncientPower", { power: 60, category: "special" }],
  ["Psybeam", { power: 65, category: "special" }],
  ["Tackle", { power: 40, category: "physical" }],
  ["Confusion", { power: 50, category: "special" }],
]);

function json(res, status, value) {
  res.writeHead(status, {
    "content-type": "application/json",
    "cache-control": "no-store",
  });
  res.end(JSON.stringify(value));
}

function readJson(req) {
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

function auth(req) {
  const value = req.headers.authorization ?? "";
  const token = value.startsWith("Bearer ") ? value.slice(7) : "";
  return tokens.get(token) ?? null;
}

function allowAccountCreation(req, res) {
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

function roomKeyFor(region, channel, eventId = "") {
  return eventId ? `${region}:ev:${eventId}` : `${region}:${channel}`;
}

function roomFor(region, channel, eventId = "") {
  const key = roomKeyFor(region, channel, eventId);
  if (!rooms.has(key)) {
    const room = new Map();
    room.region = region;
    room.wilds = new Map();
    rooms.set(key, room);
  }
  return rooms.get(key);
}

function upstreamAsset(pathname, file) {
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

async function warmWorldChunks() {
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

function safeStatic(req, res) {
  const url = new URL(req.url, `http://${req.headers.host ?? "localhost"}`);
  let pathname = decodeURIComponent(url.pathname);
  if (pathname === "/") pathname = "/index.html";
  const file = path.resolve(root, `.${pathname}`);
  if (!file.startsWith(root + path.sep) && file !== path.join(root, "index.html")) {
    json(res, 403, { error: "forbidden" });
    return;
  }
  if (pathname === "/libarchive/worker-bundle.js") {
    const worker = path.join(root, "assets", "libarchive-worker-bundle.js");
    res.writeHead(200, { "content-type": "text/javascript; charset=utf-8" });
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
      "content-type": contentType,
      "accept-ranges": "bytes",
      "content-length": size,
      "cache-control": (ext === ".html" || ext === ".js") ? "no-cache, no-store, must-revalidate" : "public, max-age=3600",
    });
    fs.createReadStream(file).pipe(res);
  });
}

async function api(req, res, url) {
  const body = ["POST", "PUT", "PATCH", "DELETE"].includes(req.method) ? await readJson(req).catch(() => null) : null;
  if (body === null && ["POST", "PUT", "PATCH", "DELETE"].includes(req.method)) {
    json(res, 400, { reason: "invalid JSON" });
    return;
  }

  if (url.pathname === "/api/stats" && req.method === "GET") {
    let playing = 0;
    for (const room of rooms.values()) playing += room.size;
    json(res, 200, {
      status: "on",
      full: false,
      closed: false,
      playing,
      peak: playing,
      accounts: users.size,
      pokemon: saves.size,
      version: "v2026.11.21.3",
      client: "5c8232a2413b",
      stream: null,
    });
    return;
  }
  if (url.pathname === "/api/events" && req.method === "GET") {
    json(res, 200, {
      economy: {},
      wares: [],
      events: calendarEvents(),
    });
    return;
  }

  if (url.pathname === "/api/plaza" && req.method === "GET") {
    const now = Date.now();
    json(res, 200, {
      ok: true,
      now,
      events: calendarEvents(now),
      cards: [],
      gifts: [
        {
          id: "gift_welcome_pack",
          title: "Adventurer's Wonder Card",
          text: "A special Mystery Gift care package for trainers in the region!",
          ends: Date.now() + 86400_000 * 30,
          claimed: false,
          color: "#3d7dca",
          delta: {
            money: 5000,
            items: { ultraBall: 10, maxPotion: 5, revive: 5, rareCandy: 3 }
          }
        }
      ],
      meets: [],
      today: { rewarded: 0, cap: 10 },
      pieces: {},
      friends: []
    });
    return;
  }

  if (url.pathname === "/api/plaza/card" && req.method === "PUT") {
    json(res, 200, { ok: true });
    return;
  }

  if (url.pathname === "/api/plaza/gift" && req.method === "POST") {
    const giftId = String(body?.id || body?.code || "gift_welcome_pack");
    json(res, 200, {
      ok: true,
      title: "Adventurer's Wonder Card",
      gift: {
        money: 5000,
        items: { ultraBall: 10, maxPotion: 5, revive: 5, rareCandy: 3 }
      }
    });
    return;
  }

  if (url.pathname === "/api/plaza/send" && req.method === "POST") {
    json(res, 200, { ok: true, gift: { items: { oranBerry: 1 } } });
    return;
  }
  if (url.pathname === "/api/status" && req.method === "GET") {
    json(res, 200, { status: "on", full: false, closed: false });
    return;
  }
  if (url.pathname === "/api/channels" && req.method === "GET") {
    json(res, 200, { channels: [0], budget: 0, full: false });
    return;
  }

  if (url.pathname === "/api/register" && req.method === "POST") {
    if (!allowAccountCreation(req, res)) return;
    const username = String(body?.username ?? "").trim();
    const password = String(body?.password ?? "");
    if (!/^[-_a-zA-Z0-9]{3,24}$/.test(username)) {
      json(res, 400, { reason: "3–24 letters, numbers, hyphens or underscores" });
      return;
    }
    if (password.length < 6) {
      json(res, 400, { reason: "Password must be at least 6 characters" });
      return;
    }
    if (users.has(username.toLowerCase())) {
      json(res, 409, { reason: "Username is already in use" });
      return;
    }
    const salt = crypto.randomBytes(16).toString("hex");
    const passwordHash = crypto.scryptSync(password, salt, 64).toString("hex") + `:${salt}`;
    const user = { username, passwordHash };
    users.set(username.toLowerCase(), user);
    saveMap("users", users);
    const token = crypto.randomBytes(24).toString("hex");
    tokens.set(token, { username });
    json(res, 200, { token, user: username, characters: [] });
    return;
  }

  if (url.pathname === "/api/convert" && req.method === "POST") {
    if (!allowAccountCreation(req, res)) return;
    const tokenHeader = req.headers.authorization?.startsWith("Bearer ")
      ? req.headers.authorization.slice(7).trim()
      : null;
    const guestToken = tokenHeader || body?.token || "";
    const session = tokens.get(guestToken);
    const username = String(body?.username ?? "").trim();
    const password = String(body?.password ?? "");

    if (!/^[-_a-zA-Z0-9]{3,24}$/.test(username)) {
      json(res, 400, { reason: "3–24 letters, numbers, hyphens or underscores" });
      return;
    }
    if (password.length < 6) {
      json(res, 400, { reason: "Password must be at least 6 characters" });
      return;
    }
    if (users.has(username.toLowerCase())) {
      json(res, 409, { reason: "Username is already in use" });
      return;
    }

    const salt = crypto.randomBytes(16).toString("hex");
    const passwordHash = crypto.scryptSync(password, salt, 64).toString("hex") + `:${salt}`;
    const user = { username, passwordHash };
    users.set(username.toLowerCase(), user);
    saveMap("users", users);

    const oldUsername = session?.username;
    const userChars = [];
    if (oldUsername) {
      for (const [cId, char] of characters.entries()) {
        if (char.user === oldUsername) {
          char.user = username;
          characters.set(cId, char);
          userChars.push(char);
        }
      }
      saveMap("characters", characters);
    }

    const newToken = crypto.randomBytes(24).toString("hex");
    tokens.set(newToken, { username });
    json(res, 200, { ok: true, token: newToken, user: username, characters: userChars });
    return;
  }

  if (url.pathname === "/api/login" && req.method === "POST") {
    const username = String(body?.username ?? "").trim().toLowerCase();
    const user = users.get(username);
    const password = String(body?.password ?? "");

    const ip = req.socket.remoteAddress || "local";
    const attempts = loginAttempts.get(ip) || { count: 0, resetAt: Date.now() + 60000 };
    if (Date.now() > attempts.resetAt) { attempts.count = 0; attempts.resetAt = Date.now() + 60000; }
    if (attempts.count >= 15) {
      json(res, 429, { reason: "Too many failed attempts. Try again in a minute." });
      return;
    }

    if (user?.banned || (user?.bannedUntil && user.bannedUntil > Date.now())) {
      json(res, 403, { reason: "Account is suspended" + (user.banReason ? `: ${user.banReason}` : ".") });
      return;
    }

    let passwordValid = false;
    if (user?.passwordHash?.includes(`:`)) {
      const [stored, salt] = user.passwordHash.split(`:`);
      passwordValid = crypto.timingSafeEqual(Buffer.from(stored, "hex"), crypto.scryptSync(password, salt, 64));
    } else if (user?.passwordHash) {
      const legacy = crypto.createHash("sha256").update(password).digest("hex");
      passwordValid = crypto.timingSafeEqual(Buffer.from(user.passwordHash, "hex"), Buffer.from(legacy, "hex"));
      if (passwordValid) {
        const salt = crypto.randomBytes(16).toString("hex");
        user.passwordHash = crypto.scryptSync(password, salt, 64).toString("hex") + `:${salt}`;
        users.set(username, user);
        saveMap("users", users);
      }
    }
    if (!user || !passwordValid) {
      attempts.count++;
      loginAttempts.set(ip, attempts);
      json(res, 401, { reason: "Incorrect username or password" });
      return;
    }
    loginAttempts.delete(ip);
    const token = crypto.randomBytes(24).toString("hex");
    tokens.set(token, { username: user.username });
    const chars = [...characters.values()].filter((c) => c.user === user.username).map(({ user, ...c }) => c);
    json(res, 200, { token, user: user.username, characters: chars });
    return;
  }

  if (url.pathname === "/api/logout" && req.method === "POST") {
    const value = req.headers.authorization ?? "";
    if (value.startsWith("Bearer ")) tokens.delete(value.slice(7));
    json(res, 200, {});
    return;
  }

  if (url.pathname === "/api/me" && req.method === "GET") {
    const account = auth(req);
    if (!account) { json(res, 401, { reason: "login required" }); return; }
    const userRoles = getUserRoles(account.username);
    const chars = [...characters.values()].filter((c) => c.user === account.username).map(({ user, ...c }) => c);
    json(res, 200, {
      user: account.username,
      characters: chars,
      mod: userRoles.includes("mod") || userRoles.includes("admin"),
      roles: userRoles
    });
    return;
  }

  if (url.pathname === "/api/characters" && req.method === "POST") {
    const account = auth(req);
    if (!account) { json(res, 401, { reason: "login required" }); return; }
    const name = String(body?.name ?? "").trim();
    if (!/^.{1,24}$/.test(name)) { json(res, 400, { reason: "Name must be 1–24 characters" }); return; }
    const id = crypto.randomBytes(8).toString("hex");
    const char = { id, name, region: "world-kanto", user: account.username };
    characters.set(id, char);
    saveMap("characters", characters);
    const { user, ...publicChar } = char;
    json(res, 200, publicChar);
    return;
  }

  if (url.pathname.startsWith("/api/characters/") && req.method === "DELETE") {
    const account = auth(req);
    if (!account) { json(res, 401, { reason: "login required" }); return; }
    const id = url.pathname.split("/").pop();
    const char = characters.get(id);
    if (!char || char.user !== account.username) { json(res, 404, { reason: "character not found" }); return; }
    characters.delete(id);
    saveMap("characters", characters);
    json(res, 200, {});
    return;
  }

  if (url.pathname.startsWith("/api/characters/") && req.method === "PATCH") {
    const account = auth(req);
    if (!account) { json(res, 401, { reason: "login required" }); return; }
    const id = url.pathname.split("/").pop();
    const char = characters.get(id);
    if (!char || char.user !== account.username) { json(res, 404, { reason: "character not found" }); return; }
    const newName = String(body?.name ?? "").trim();
    if (!/^.{1,24}$/.test(newName)) { json(res, 400, { reason: "Name must be 1–24 characters" }); return; }
    char.name = newName;
    characters.set(id, char);
    saveMap("characters", characters);
    json(res, 200, { ok: true, name: newName });
    return;
  }

  if (url.pathname === "/api/save" && ["GET", "PUT", "DELETE"].includes(req.method)) {
    const account = auth(req);
    if (!account) { json(res, 401, { reason: "login required" }); return; }
    const char = url.searchParams.get("char");
    const slot = url.searchParams.get("slot") ?? "MAIN";
    if (!char || characters.get(char)?.user !== account.username) { json(res, 403, { reason: "wrong character" }); return; }
    const key = `${char}:${slot}`;
    if (req.method === "DELETE") {
      saves.delete(key);
      saveMap("saves", saves);
      json(res, 200, { resetAt: Date.now() });
      return;
    }
    if (req.method === "PUT") {
      const current = saves.get(key);
      const rev = (current?.rev ?? 0) + 1;
      saves.set(key, { rev, data: body?.data, savedAt: Date.now(), slot });
      saveMap("saves", saves);
      json(res, 200, { rev, own: true });
      return;
    }
    const save = saves.get(key);
    if (!save) { json(res, 404, { reason: "no save" }); return; }
    json(res, 200, { ...save, resetAt: 0 });
    return;
  }

  if (url.pathname === "/api/quests") {
    const account = auth(req);
    if (!account) { json(res, 401, { reason: "login required" }); return; }
    const char = url.searchParams.get("char") ?? "";
    if (req.method === "GET") { json(res, 200, { quests: quests.get(char) ?? [], npc: npcState.get(char) ?? {} }); return; }
    if (req.method === "PUT") {
      quests.set(char, Array.isArray(body?.quests) ? body.quests : []);
      npcState.set(char, body?.npc ?? {});
      saveMap("quests", quests);
      saveMap("npc-state", npcState);
      json(res, 200, { ok: true });
      return;
    }
  }

  if (url.pathname === "/api/party") {
    const account = auth(req);
    if (!account) { json(res, 401, { reason: "login required" }); return; }
    const char = url.searchParams.get("char") ?? "";
    if (req.method === "GET") { json(res, 200, { party: parties.get(char) ?? [] }); return; }
    if (req.method === "PUT") {
      parties.set(char, Array.isArray(body?.members) ? body.members : []);
      saveMap("parties", parties);
      json(res, 200, { ok: true, members: parties.get(char) });
      return;
    }
  }

  if (url.pathname === "/api/local-roms" && req.method === "GET") {
    const dir = path.join(root, "roms-source");
    const files = fs.existsSync(dir)
      ? fs.readdirSync(dir).filter((name) => fs.statSync(path.join(dir, name)).isFile()).map((name) => ({
        name,
        url: `/roms-source/${encodeURIComponent(name)}`,
        size: fs.statSync(path.join(dir, name)).size,
      }))
      : [];
    json(res, 200, { files });
    return;
  }

  if (url.pathname === "/api/local-cache-status" && req.method === "GET") {
    const assetsDir = path.join(root, "assets");
    json(res, 200, {
      ...worldWarmStatus,
      inflight: inflightAssets.size,
      cachedWorldChunks: fs.existsSync(assetsDir)
        ? fs.readdirSync(assetsDir).filter((name) => /^world-.*\.js$/.test(name)).length
        : 0,
    });
    return;
  }

  if (url.pathname === "/api/battles") {
    const account = auth(req);
    if (!account) { json(res, 401, { reason: "login required" }); return; }
    const char = url.searchParams.get("char") ?? "";
    if (!char || characters.get(char)?.user !== account.username) { json(res, 403, { reason: "wrong character" }); return; }
    if (req.method === "GET") { json(res, 200, { battle: battles.get(char) ?? null }); return; }
    if (req.method === "PUT") {
      const existing = battles.get(char);
      if (!existing) {
        const battle = { id: crypto.randomBytes(8).toString("hex"), char, phase: "active", players: [char], state: { enemyHp: 57, playerHp: 57, turn: 0, enemy: body?.enemy ?? { species: "Rattata", level: 5 } }, updatedAt: Date.now() };
        battles.set(char, battle);
        saveMap("battles", battles);
        json(res, 200, battle);
        return;
      }
      if (body?.action) {
        if (existing.phase !== "active") { json(res, 409, { reason: "battle is not active", battle: existing }); return; }
        const move = battleMoves.get(String(body.action.move ?? ""));
        if (!move) { json(res, 400, { reason: "unknown move" }); return; }
        const damage = move.category === "status" ? 0 : Math.max(1, move.power - 5);
        const state = existing.state ?? {};
        const hp = Math.max(0, Number(state.enemyHp ?? 57) - damage);
        const aiDamage = hp <= 0 ? 0 : 3 + (Number(state.turn ?? 0) % 5);
        const playerHp = Math.max(0, Number(state.playerHp ?? 57) - aiDamage);
        const turn = Number(state.turn ?? 0) + 1;
        const updated = { ...existing, phase: hp <= 0 ? "won" : playerHp <= 0 ? "lost" : "active", state: { ...state, enemyHp: hp, playerHp, turn, lastAction: { move: body.action.move, power: move.power }, aiAction: hp <= 0 ? null : { move: "Tackle", power: aiDamage } }, updatedAt: Date.now() };
        battles.set(char, updated);
        saveMap("battles", battles);
        json(res, 200, updated);
        return;
      }
    }
  }

  if (url.pathname === "/api/trades") {
    const account = auth(req);
    if (!account) { json(res, 401, { reason: "login required" }); return; }
    const normalizeOffer = (offer = {}) => ({
      pokemonUid: typeof offer.pokemonUid === "string" ? offer.pokemonUid : null,
      money: Number.isSafeInteger(offer.money) && offer.money > 0 ? offer.money : 0,
    });
    if (req.method === "POST") {
      const from = String(body?.char ?? "");
      const to = String(body?.to ?? "");
      if (characters.get(from)?.user !== account.username || !characters.has(to) || from === to) {
        json(res, 403, { reason: "invalid trade participants" });
        return;
      }
      const id = crypto.randomBytes(12).toString("hex");
      const trade = { id, participants: [from, to], offers: { [from]: normalizeOffer(body?.offer) }, accepted: [], state: "open", createdAt: Date.now() };
      trades.set(id, trade);
      saveMap("trades", trades);
      json(res, 201, { trade });
      return;
    }
    const char = url.searchParams.get("char") ?? "";
    if (req.method === "GET") { json(res, 200, { trade: trades.get(char) ?? null }); return; }
    if (req.method === "PUT") {
      trades.set(char, { char, offer: body?.offer ?? null, state: body?.state ?? "pending", updatedAt: Date.now() });
      saveMap("trades", trades);
      json(res, 200, { ok: true, trade: trades.get(char) });
      return;
    }
  }

  if (url.pathname.startsWith("/api/trades/") && url.pathname.endsWith("/accept") && req.method === "POST") {
    const account = auth(req);
    if (!account) { json(res, 401, { reason: "login required" }); return; }
    const id = url.pathname.split("/").at(-2);
    const char = String(body?.char ?? "");
    const trade = trades.get(id);
    if (!trade || !trade.participants.includes(char) || characters.get(char)?.user !== account.username) {
      json(res, 404, { reason: "trade not found" });
      return;
    }
    if (trade.state !== "open") { json(res, 409, { reason: "trade is not open", trade }); return; }
    trade.offers[char] = body?.offer ? {
      pokemonUid: typeof body.offer.pokemonUid === "string" ? body.offer.pokemonUid : null,
      money: Number.isSafeInteger(body.offer.money) && body.offer.money > 0 ? body.offer.money : 0,
    } : (trade.offers[char] ?? { pokemonUid: null, money: 0 });
    trade.accepted = [...new Set([...trade.accepted, char])];
    if (trade.accepted.length < 2) {
      trades.set(id, trade);
      saveMap("trades", trades);
      json(res, 200, { ok: true, settled: false, trade });
      return;
    }

    const [first, second] = trade.participants;
    const firstKey = `${first}:MAIN`;
    const secondKey = `${second}:MAIN`;
    const firstSave = saves.get(firstKey);
    const secondSave = saves.get(secondKey);
    if (!firstSave?.data || !secondSave?.data) {
      json(res, 409, { reason: "both trainers need a cloud save before trading" });
      return;
    }
    const firstData = structuredClone(firstSave.data);
    const secondData = structuredClone(secondSave.data);
    const firstOffer = trade.offers[first] ?? { pokemonUid: null, money: 0 };
    const secondOffer = trade.offers[second] ?? { pokemonUid: null, money: 0 };

    const removePokemon = (data, uid) => {
      if (!uid) return null;
      for (const field of ["party", "box"]) {
        const list = Array.isArray(data[field]) ? data[field] : [];
        const index = list.findIndex((mon) => mon?.uid === uid);
        if (index >= 0) return list.splice(index, 1)[0];
      }
      return null;
    };
    const addPokemon = (data, mon) => {
      if (!mon) return;
      data.party = Array.isArray(data.party) ? data.party : [];
      data.box = Array.isArray(data.box) ? data.box : [];
      (data.party.length < 6 ? data.party : data.box).push(mon);
    };
    const firstMon = removePokemon(firstData, firstOffer.pokemonUid);
    const secondMon = removePokemon(secondData, secondOffer.pokemonUid);
    if ((firstOffer.pokemonUid && !firstMon) || (secondOffer.pokemonUid && !secondMon)) {
      json(res, 409, { reason: "offered Pokémon no longer belongs to the offering trainer" });
      return;
    }
    firstData.progress = firstData.progress && typeof firstData.progress === "object" ? firstData.progress : {};
    secondData.progress = secondData.progress && typeof secondData.progress === "object" ? secondData.progress : {};
    const firstMoney = Number(firstData.progress.money ?? 0);
    const secondMoney = Number(secondData.progress.money ?? 0);
    if (firstMoney < firstOffer.money || secondMoney < secondOffer.money) {
      json(res, 409, { reason: "not enough money for the accepted offer" });
      return;
    }
    addPokemon(firstData, secondMon);
    addPokemon(secondData, firstMon);
    firstData.progress.money = firstMoney - firstOffer.money + secondOffer.money;
    secondData.progress.money = secondMoney - secondOffer.money + firstOffer.money;

    const now = Date.now();
    const nextSaves = new Map(saves);
    nextSaves.set(firstKey, { ...firstSave, data: firstData, rev: (firstSave.rev ?? 0) + 1, savedAt: now });
    nextSaves.set(secondKey, { ...secondSave, data: secondData, rev: (secondSave.rev ?? 0) + 1, savedAt: now });
    const completedTrade = { ...trade, state: "settled", settledAt: now };
    const nextTrades = new Map(trades);
    nextTrades.set(id, completedTrade);
    sqlite.db.transaction(() => {
      sqlite.set("saves", Object.fromEntries(nextSaves));
      sqlite.set("trades", Object.fromEntries(nextTrades));
    })();
    saves.clear();
    for (const [key, value] of nextSaves) saves.set(key, value);
    trades.set(id, completedTrade);
    json(res, 200, { ok: true, settled: true, trade: completedTrade });
    return;
  }

  if (url.pathname === "/api/world/edits") {
    const region = url.searchParams.get("region") ?? "";
    if (req.method === "GET") {
      const rows = region ? (worldEdits.get(region)?.rows ?? []) : [];
      const at = region ? (worldEdits.get(region)?.at ?? 0) : 0;
      res.writeHead(200, { "content-type": "application/x-ndjson", "cache-control": "no-store" });
      res.end(`${JSON.stringify({ at, finished: true, region, rows })}\n`);
      return;
    }
    if (req.method === "PUT") {
      const targetRegion = body?.region ?? region;
      const rows = Array.isArray(body?.rows) ? body.rows : [];
      if (!targetRegion) { json(res, 400, { reason: "region required" }); return; }
      const at = Date.now();
      worldEdits.set(targetRegion, { at, rows });
      saveMap("world-edits", worldEdits);
      json(res, 200, { at, regions: [{ region: targetRegion }] });
      return;
    }
  }

  if (url.pathname === "/api/safety") {
    const account = auth(req);
    if (!account) { json(res, 401, { reason: "login required" }); return; }
    if (req.method === "GET") {
      json(res, 200, { ok: true, rules: safetyRules.get(account.username) ?? {}, locked: false });
      return;
    }
    if (req.method === "PUT") {
      safetyRules.set(account.username, body?.rules ?? body ?? {});
      saveMap("safety", safetyRules);
      json(res, 200, { ok: true, locked: false });
      return;
    }
  }

  if (url.pathname === "/api/letters") {
    const account = auth(req);
    if (!account) { json(res, 401, { reason: "login required" }); return; }
    const userLetters = letters.get(account.username) ?? [];
    json(res, 200, { ok: true, letters: userLetters });
    return;
  }

  if (url.pathname === "/api/letter") {
    const account = auth(req);
    if (!account) { json(res, 401, { reason: "login required" }); return; }
    if (req.method === "POST") {
      const recipient = (body?.to ?? "").replace(/^@/, "").toLowerCase();
      const senderChar = characters.get(body?.char ?? "");
      const newLetter = {
        id: crypto.randomBytes(8).toString("hex"),
        user: account.username,
        name: senderChar?.name ?? account.username,
        text: body?.text ?? "",
        react: body?.react ?? null,
        at: Date.now(),
        grp: null,
      };
      const current = letters.get(recipient) ?? [];
      letters.set(recipient, [...current, newLetter]);
      saveMap("letters", letters);

      notifyPlayer(recipient, { t: "letter" });
      notifyPlayer(recipient, { t: "mail", n: 1, char: recipient });
      json(res, 200, { ok: true });
      return;
    }
  }

  if (url.pathname === "/api/friends") {
    const account = auth(req);
    if (!account) { json(res, 401, { reason: "login required" }); return; }
    const userKey = account.username;
    const current = friends.get(userKey) ?? [];

    if (req.method === "GET") {
      json(res, 200, { ok: true, friends: current, code: userKey });
      return;
    }
    if (req.method === "POST") {
      const targetUser = (body?.user ?? "").replace(/^@/, "").toLowerCase();
      if (!targetUser) {
        json(res, 400, { ok: false, reason: "invalid user" });
        return;
      }
      const existing = current.find((f) => f.user?.toLowerCase() === targetUser);
      let next;
      if (existing) {
        next = current;
      } else {
        next = [...current, { user: targetUser, state: "friend", where: null }];
        friends.set(userKey, next);
        saveMap("friends", friends);
      }
      notifyPlayer(targetUser, { t: "friend-request", user: userKey });
      json(res, 200, { ok: true, state: "friend", user: targetUser, friends: next });
      return;
    }
    if (req.method === "DELETE") {
      const targetUser = (url.searchParams.get("user") ?? "").replace(/^@/, "").toLowerCase();
      const next = current.filter((f) => f.user?.toLowerCase() !== targetUser);
      friends.set(userKey, next);
      saveMap("friends", friends);
      json(res, 200, { ok: true, friends: next });
      return;
    }
    if (req.method === "PUT") {
      friends.set(userKey, Array.isArray(body?.friends) ? body.friends : []);
      saveMap("friends", friends);
      json(res, 200, { ok: true, friends: friends.get(userKey) });
      return;
    }
  }

  if (url.pathname === "/api/guild") {
    const account = auth(req);
    if (!account) { json(res, 401, { reason: "login required" }); return; }
    const char = url.searchParams.get("char") ?? "";
    if (req.method === "GET") {
      const gEntry = guilds.get(char);
      const currentGuildName = typeof gEntry?.guild === "object" ? gEntry?.guild?.name : gEntry?.guild;
      if (!currentGuildName) {
        json(res, 200, {
          guild: null,
          role: null,
          invites: guildInvites.get(char) ?? []
        });
        return;
      }

      const isLeader = gEntry.role === "Leader" || gEntry.role === "leader" || gEntry.leader === true || gEntry.guild?.leads === true;
      const members = [];
      for (const [cId, entry] of guilds.entries()) {
        const entryGName = typeof entry?.guild === "object" ? entry?.guild?.name : entry?.guild;
        if (entryGName && entryGName.toLowerCase() === currentGuildName.toLowerCase()) {
          const charData = characters.get(cId);
          const entryIsLead = entry.role === "Leader" || entry.role === "leader" || entry.leader === true || entry.guild?.leads === true;
          members.push({
            name: charData?.name || cId,
            user: charData?.user || "",
            leader: entryIsLead
          });
        }
      }

      const selfChar = characters.get(char);
      if (!members.some(m => m.name === (selfChar?.name || char))) {
        members.push({
          name: selfChar?.name || char,
          user: account.username,
          leader: isLeader
        });
      }

      json(res, 200, {
        ok: true,
        guild: {
          name: currentGuildName,
          leads: isLeader
        },
        role: isLeader ? "Leader" : (gEntry.role || "Member"),
        members,
        invites: []
      });
      return;
    }
    if (req.method === "PUT") {
      const gName = typeof body?.guild === "object" ? body?.guild?.name : body?.guild;
      const isLead = body?.role === "Leader" || body?.role === "leader" || body?.leader === true || body?.guild?.leads === true;
      guilds.set(char, {
        guild: gName ?? null,
        role: body?.role ?? (isLead ? "Leader" : "Member"),
        leader: isLead,
        updatedAt: Date.now()
      });
      saveMap("guilds", guilds);
      json(res, 200, { ok: true, guild: guilds.get(char) }); return;
    }
  }

  if (url.pathname === "/api/mounts") {
    const account = auth(req);
    if (!account) { json(res, 401, { reason: "login required" }); return; }
    const char = url.searchParams.get("char") ?? "";
    if (req.method === "GET") { json(res, 200, mounts.get(char) ?? { riding: false, flying: false, species: null }); return; }
    if (req.method === "PUT") {
      mounts.set(char, { riding: body?.riding === true, flying: body?.flying === true, species: body?.species ?? null, place: body?.place ?? "", updatedAt: Date.now() });
      saveMap("mounts", mounts);
      json(res, 200, { ok: true, mount: mounts.get(char) }); return;
    }
  }

  if (url.pathname === "/api/gym-state") {
    const account = auth(req);
    if (!account) { json(res, 401, { reason: "login required" }); return; }
    const char = url.searchParams.get("char") ?? "";
    if (req.method === "GET") { json(res, 200, gymState.get(char) ?? { badges: [], league: null, tower: null }); return; }
    if (req.method === "PUT") {
      gymState.set(char, { badges: Array.isArray(body?.badges) ? body.badges : [], league: body?.league ?? null, tower: body?.tower ?? null, updatedAt: Date.now() });
      saveMap("gym-state", gymState);
      json(res, 200, { ok: true, state: gymState.get(char) }); return;
    }
  }

  if (url.pathname === "/api/economy") {
    const account = auth(req);
    if (!account) { json(res, 401, { reason: "login required" }); return; }
    const char = url.searchParams.get("char") ?? "";
    if (req.method === "GET") { json(res, 200, economy.get(char) ?? { money: 3000, stall: null, inventory: [] }); return; }
    if (req.method === "PUT") {
      economy.set(char, { money: Number(body?.money ?? 3000), stall: body?.stall ?? null, inventory: Array.isArray(body?.inventory) ? body.inventory : [], updatedAt: Date.now() });
      saveMap("economy", economy);
      json(res, 200, { ok: true, economy: economy.get(char) }); return;
    }
  }

  if (url.pathname === "/api/world-events") {
    if (req.method === "GET") { json(res, 200, { events: [...worldEvents.values()] }); return; }
    if (req.method === "PUT") {
      const id = String(body?.id ?? crypto.randomBytes(8).toString("hex"));
      const previous = worldEvents.get(id) ?? {};
      const event = {
        ...previous,
        id,
        type: body?.type ?? previous.type ?? "event",
        region: body?.region ?? previous.region ?? "",
        state: body?.state ?? previous.state ?? "active",
        updatedAt: Date.now(),
      };
      if (typeof body?.title === "string") event.title = body.title.slice(0, 120);
      if (typeof body?.text === "string") event.text = body.text.slice(0, 1000);
      const starts = Number(body?.starts);
      const ends = Number(body?.ends);
      if (Number.isFinite(starts) && Number.isFinite(ends) && ends > starts) {
        event.starts = starts;
        event.ends = ends;
      }
      worldEvents.set(id, event);
      saveMap("world-events", worldEvents);
      json(res, 200, { ok: true, event: worldEvents.get(id) }); return;
    }
  }

  if (url.pathname === "/api/grace") {
    const account = auth(req);
    if (!account) { json(res, 401, { reason: "login required" }); return; }
    json(res, 200, { ok: true, tickets: null });
    return;
  }

  if (url.pathname === "/api/account-box") {
    const account = auth(req);
    if (!account) { json(res, 401, { reason: "login required" }); return; }
    if (req.method === "GET") {
      json(res, 200, { ok: true, list: accountBoxes.get(account.username) ?? [] });
      return;
    }
    if (req.method === "POST") {
      const current = accountBoxes.get(account.username) ?? [];
      const rev = (body?.rev ?? 0) + 1;
      const id = "acctbox_" + Date.now();

      if (body?.put) {
        const mon = body.put.mon || body.put.rec;
        const entry = {
          uid: body.put.uid ?? (mon?.uid || crypto.randomBytes(6).toString("hex")),
          mon: mon,
          by: account.username,
          byChar: body.char ?? "",
          at: Date.now(),
        };
        const next = [...current, entry];
        accountBoxes.set(account.username, next);
        saveMap("account-boxes", accountBoxes);
        const delta = {
          take: [{ from: body.put.from ?? "box", uid: entry.uid, i: body.put.i ?? 0 }],
        };
        json(res, 200, { ok: true, id, why: "Account Box: put in", delta, rev });
        return;
      }

      if (body?.take) {
        const uid = body.take.uid;
        const index = current.findIndex((x) => x.uid === uid || x.mon?.uid === uid);
        if (index === -1) {
          json(res, 400, { ok: false, why: "not found", text: "That Pokémon is no longer in the Account Box." });
          return;
        }
        const mon = current[index].mon;
        const next = current.filter((_, i) => i !== index);
        accountBoxes.set(account.username, next);
        saveMap("account-boxes", accountBoxes);
        const delta = {
          give: [mon],
        };
        json(res, 200, { ok: true, id, why: "Account Box: take out", delta, rev });
        return;
      }

      json(res, 200, { ok: true, list: current });
      return;
    }
  }

  if (url.pathname === "/api/stalls") {
    const place = url.searchParams.get("place") ?? "";
    json(res, 200, { ok: true, place, list: stalls.get(place) ?? [] });
    return;
  }

  if (url.pathname === "/api/stall") {
    const account = auth(req);
    if (!account) { json(res, 401, { reason: "login required" }); return; }
    const op = body?.op ?? "open";
    const place = body?.place ?? "world-kanto";
    const current = stalls.get(place) ?? [];
    const rev = (body?.rev ?? 0) + 1;

    if (op === "open") {
      const stall = {
        id: body?.id ?? crypto.randomBytes(6).toString("hex"),
        char: body?.char ?? "",
        title: body?.title ?? "Player Stall",
        place,
        x: body?.x ?? 0,
        z: body?.z ?? 0,
        f: body?.f ?? 0,
        keeper: body?.keeper ?? null,
        lots: body?.lots ?? [],
        till: 0,
        updatedAt: Date.now(),
      };
      const next = [...current.filter((x) => x.char !== stall.char), stall];
      stalls.set(place, next);
      saveMap("stalls", stalls);
      broadcastToRoom(place, { t: "stalls", place, list: next });
      json(res, 200, { ok: true, id: stall.id, why: "stall opened", delta: {}, rev, place, list: next });
      return;
    }

    if (op === "close") {
      const charId = body?.char ?? "";
      const stall = current.find((x) => x.char === charId || x.id === body?.id);
      const next = current.filter((x) => x.char !== charId && x.id !== body?.id);
      stalls.set(place, next);
      saveMap("stalls", stalls);
      broadcastToRoom(place, { t: "stalls", place, list: next });
      json(res, 200, { ok: true, id: stall?.id ?? "closed", why: "stall closed", delta: {}, rev, place, list: next });
      return;
    }

    if (op === "till") {
      const charId = body?.char ?? "";
      const stall = current.find((x) => x.char === charId || x.id === body?.id);
      const tillAmount = stall?.till ?? 0;
      if (stall) stall.till = 0;
      stalls.set(place, current);
      saveMap("stalls", stalls);
      json(res, 200, { ok: true, id: stall?.id ?? "till", why: "till emptied", delta: { money: tillAmount }, rev, place, list: current });
      return;
    }

    if (op === "buy") {
      const stall = current.find((x) => x.id === body?.id);
      if (!stall) {
        json(res, 400, { ok: false, why: "Stall no longer open.", text: "This stall is no longer open." });
        return;
      }
      const lotIndex = Number(body?.lot);
      const lot = stall.lots?.[lotIndex];
      if (!lot) {
        json(res, 400, { ok: false, why: "Sold out", text: "That item has already been sold." });
        return;
      }
      const qty = Math.max(1, Math.min(Number(lot.n ?? 1), Number(body?.n ?? 1)));
      const totalPrice = (lot.price ?? 0) * qty;

      let delta;
      if (lot.mon) {
        delta = { money: -totalPrice, give: [lot.mon] };
        stall.lots.splice(lotIndex, 1);
      } else {
        delta = { money: -totalPrice, items: { [lot.item]: qty } };
        lot.n = (lot.n ?? 1) - qty;
        if (lot.n <= 0) stall.lots.splice(lotIndex, 1);
      }
      stall.till = (stall.till ?? 0) + totalPrice;
      stalls.set(place, current);
      saveMap("stalls", stalls);

      const buyerChar = characters.get(body?.char ?? "");
      const whatName = lot.mon ? (lot.mon.nick || "Pokémon") : (lot.item || "item");
      notifyPlayer(stall.char, {
        t: "sold",
        by: buyerChar?.name ?? "A customer",
        what: whatName,
        n: qty,
        price: totalPrice,
      });

      broadcastToRoom(place, { t: "stalls", place, list: current });
      json(res, 200, { ok: true, id: stall.id, why: "bought", delta, rev, place, list: current });
      return;
    }

    json(res, 200, { ok: true, place, list: current });
    return;
  }

  if (url.pathname === "/api/silph") {
    const account = auth(req);
    if (!account) { json(res, 401, { reason: "login required" }); return; }
    const rev = (body?.rev ?? 0) + 1;
    const id = "silph_" + Date.now();
    const ball = body?.ball ?? "pokeBall";
    const ref = body?.ref ?? {};
    const delta = {
      items: { [ball]: -1 },
      edit: [{ ref, mon: { ball } }],
      mons: [{ uid: ref.uid, ball }],
    };
    json(res, 200, { ok: true, id, why: "Silph Co.: a new ball", delta, rev });
    return;
  }

  if (url.pathname === "/api/report") {
    const reportId = crypto.randomBytes(6).toString("hex");
    reports.set(reportId, { body, at: Date.now() });
    saveMap("reports", reports);
    json(res, 200, { ok: true, id: reportId });
    return;
  }

  if (url.pathname === "/api/match" && req.method === "POST") {
    const account = auth(req);
    if (!account) { json(res, 401, { reason: "login required" }); return; }
    const charId = String(body?.char ?? "");
    const char = characters.get(charId);
    if (!char) { json(res, 400, { reason: "character not found" }); return; }
    const place = String(body?.place ?? "");
    const format = String(body?.format ?? "open");
    const channel = Number(body?.channel ?? 1);

    let matchedEntry = null;
    for (const [otherCharId, entry] of matchmakingQueue) {
      if (otherCharId !== charId && entry.format === format) {
        matchedEntry = entry;
        break;
      }
    }

    if (matchedEntry) {
      matchmakingQueue.delete(matchedEntry.char.id);
      clearTimeout(matchedEntry.timer);
      const matchId = "m_" + crypto.randomBytes(6).toString("hex");

      json(res, 200, {
        matched: { user: matchedEntry.account.username, name: matchedEntry.char.name, char: matchedEntry.char.id },
        challenger: account.username,
        match: matchId,
        channel: matchedEntry.channel,
      });

      json(matchedEntry.res, 200, {
        matched: { user: account.username, name: char.name, char: char.id },
        challenger: account.username,
        match: matchId,
        channel: matchedEntry.channel,
      });
      return;
    }

    const timer = setTimeout(() => {
      matchmakingQueue.delete(charId);
      json(res, 200, { matched: null, text: "Nobody else is looking for a battle right now. Try again in a while!" });
    }, 10_000);

    req.on("close", () => {
      if (matchmakingQueue.has(charId)) {
        clearTimeout(timer);
        matchmakingQueue.delete(charId);
      }
    });

    matchmakingQueue.set(charId, { account, char, place, format, channel, res, timer });
    return;
  }

  if (url.pathname === "/api/tale" && req.method === "POST") {
    const account = auth(req);
    if (!account) { json(res, 401, { reason: "login required" }); return; }
    const charId = String(body?.char ?? "");
    const tid = String(body?.tid ?? "");
    const current = tales.get(charId) ?? [];
    current.push({ tid, mon: body?.mon, level: body?.level, won: body?.won, at: Date.now() });
    tales.set(charId, current);
    saveMap("tales", tales);
    json(res, 200, { ok: true });
    return;
  }

  if (url.pathname === "/api/tales" && req.method === "GET") {
    const account = auth(req);
    if (!account) { json(res, 401, { reason: "login required" }); return; }
    const charId = url.searchParams.get("char") ?? "";
    const tids = (url.searchParams.get("tids") ?? "").split(",").filter(Boolean);
    const userTales = tales.get(charId) ?? [];
    const result = {};
    for (const tid of tids) {
      result[tid] = userTales.filter(t => t.tid === tid);
    }
    json(res, 200, { ok: true, tales: result });
    return;
  }

  if (url.pathname === "/api/board") {
    if (req.method === "POST") {
      const account = auth(req);
      if (!account) { json(res, 401, { reason: "login required" }); return; }
      const boardId = String(body?.board ?? body?.id ?? "hall");
      boards.set(boardId, { ...body, at: Date.now() });
      saveMap("boards", boards);
      json(res, 200, { ok: true });
      return;
    }
    if (req.method === "GET") {
      const boardId = url.searchParams.get("id") ?? "hall";
      json(res, 200, { ok: true, ...(boards.get(boardId) ?? {}) });
      return;
    }
  }

  if (url.pathname === "/api/ladder" && req.method === "GET") {
    const charId = url.searchParams.get("char") ?? "";
    const format = url.searchParams.get("format") ?? "";

    if (charId && !format) {
      const ratings = {
        standard: { elo: 1200, wins: 0, losses: 0, streak: 0 },
        tower: { elo: 1000, wins: 0, losses: 0, streak: 0 },
        frontier: { elo: 1000, wins: 0, losses: 0, streak: 0 },
      };
      const char = characters.get(charId);
      if (char?.ratings) {
        Object.assign(ratings, char.ratings);
      }
      json(res, 200, { ok: true, ratings });
      return;
    }

    if (format) {
      const ladder = [];
      let rank = 1;
      for (const [cId, c] of characters.entries()) {
        const rating = c?.ratings?.[format]?.elo ?? 1200;
        ladder.push({
          rank: rank++,
          id: cId,
          user: c.user,
          name: c.name,
          rating,
          streak: c?.ratings?.[format]?.streak ?? 0,
        });
      }
      ladder.sort((a, b) => b.rating - a.rating);
      ladder.forEach((item, idx) => { item.rank = idx + 1; });
      const you = charId ? ladder.find((x) => x.id === charId) || { rank: ladder.length + 1, rating: 1200, streak: 0 } : null;
      json(res, 200, { ok: true, format, ladder: ladder.slice(0, 50), you });
      return;
    }

    json(res, 200, { ok: true, ladder: [] });
    return;
  }

  if (url.pathname === "/api/card" && req.method === "GET") {
    const targetUser = (url.searchParams.get("user") ?? "").trim();
    if (!targetUser) {
      json(res, 400, { reason: "user parameter required" });
      return;
    }
    const charList = [...characters.values()].filter((c) => c.user.toLowerCase() === targetUser.toLowerCase());
    const leadChar = charList[0];
    const badgesCount = leadChar?.badges ? (Array.isArray(leadChar.badges) ? leadChar.badges.length : Object.keys(leadChar.badges).length) : 0;
    const dexCount = leadChar?.dex ? (Array.isArray(leadChar.dex) ? leadChar.dex.length : Object.keys(leadChar.dex).length) : 0;

    const cardLines = [
      `Badges: ${badgesCount}`,
      `Pokédex: ${dexCount}`,
      `PvP Rating: ${leadChar?.ratings?.standard?.elo ?? 1200}`,
      `Guild: ${leadChar?.guild || (typeof guilds.get(leadChar?.id)?.guild === "object" ? guilds.get(leadChar?.id)?.guild?.name : guilds.get(leadChar?.id)?.guild) || "None"}`,
    ];

    json(res, 200, {
      ok: true,
      name: leadChar?.name || targetUser,
      user: targetUser,
      card: cardLines,
    });
    return;
  }

  if (url.pathname === "/api/mod/ban" && req.method === "POST") {
    const account = auth(req);
    if (!account) { json(res, 401, { reason: "login required" }); return; }
    if (!isStaff(account)) { json(res, 403, { reason: "staff required" }); return; }
    const targetUser = String(body?.user ?? "").trim().toLowerCase();
    const days = Number(body?.days ?? 0);
    const reason = String(body?.reason ?? "Suspended by moderator");
    const u = users.get(targetUser);
    if (!u) { json(res, 404, { reason: "user not found" }); return; }
    u.banned = true;
    u.bannedUntil = days > 0 ? Date.now() + days * 86400000 : null;
    u.banReason = reason;
    users.set(targetUser, u);
    saveMap("users", users);

    for (const [, r] of rooms) {
      for (const [, p] of r) {
        if (p.char?.user?.toLowerCase() === targetUser) {
          try {
            p.ws.send(JSON.stringify({ t: "sys", text: `Your account has been suspended: ${reason}` }));
            p.ws.close();
          } catch { }
        }
      }
    }
    json(res, 200, { ok: true });
    return;
  }

  if (url.pathname === "/api/staff/reach" && req.method === "POST") {
    const account = auth(req);
    if (!account) { json(res, 401, { reason: "login required" }); return; }
    if (!isStaff(account)) { json(res, 403, { reason: "staff required" }); return; }
    const act = String(body?.act ?? "");
    const targetQuery = String(body?.account ?? "").trim().toLowerCase();
    const min = Number(body?.min ?? 10);
    const at = body?.at;

    let targetPlayer = null;
    for (const [, r] of rooms) {
      for (const [, p] of r) {
        if (p.char?.user?.toLowerCase() === targetQuery || p.char?.name?.toLowerCase() === targetQuery) {
          targetPlayer = p;
          break;
        }
      }
      if (targetPlayer) break;
    }

    if (act === "tp") {
      if (!targetPlayer) { json(res, 404, { error: "Player is not online." }); return; }
      json(res, 200, {
        ok: true,
        name: targetPlayer.char.name,
        place: targetPlayer.region,
        x: targetPlayer.lastFrame?.a?.[0] ?? 0,
        z: targetPlayer.lastFrame?.a?.[1] ?? 0,
        n: targetPlayer.channel ?? 1,
      });
      return;
    }

    if (act === "summon") {
      if (!targetPlayer) { json(res, 404, { error: "Player is not online." }); return; }
      const summonPlace = at?.place ?? targetPlayer.region;
      const summonX = at?.x ?? 0;
      const summonZ = at?.z ?? 0;
      const summonN = at?.n ?? 1;
      const summonEv = at?.ev;
      targetPlayer.ws.send(JSON.stringify({
        t: "staff",
        op: "go",
        place: summonPlace,
        x: summonX,
        z: summonZ,
        n: summonN,
        ...(summonEv ? { ev: summonEv } : {}),
        by: account.username,
      }));
      json(res, 200, {
        ok: true,
        name: targetPlayer.char.name,
        place: summonPlace,
        x: summonX,
        z: summonZ,
        n: summonN,
        ...(summonEv ? { ev: summonEv } : {}),
        text: `Summoned ${targetPlayer.char.name}.`,
      });
      return;
    }

    if (act === "mute") {
      mutedUsers.set(targetQuery, Date.now() + min * 60000);
      if (targetPlayer) {
        targetPlayer.ws.send(JSON.stringify({ t: "sys", text: `You have been muted by staff for ${min} minutes.` }));
      }
      json(res, 200, { ok: true, text: `Muted @${targetQuery} for ${min} minutes.` });
      return;
    }

    if (act === "unmute") {
      mutedUsers.delete(targetQuery);
      if (targetPlayer) {
        targetPlayer.ws.send(JSON.stringify({ t: "sys", text: "You have been unmuted." }));
      }
      json(res, 200, { ok: true, text: `Unmuted @${targetQuery}.` });
      return;
    }

    if (act === "kick") {
      if (targetPlayer) {
        targetPlayer.ws.send(JSON.stringify({ t: "sys", text: "You have been kicked by staff." }));
        targetPlayer.ws.close();
      }
      json(res, 200, { ok: true, text: `Kicked @${targetQuery}.` });
      return;
    }

    if (act === "heal") {
      if (targetPlayer) {
        targetPlayer.ws.send(JSON.stringify({ t: "staff", op: "heal" }));
      }
      json(res, 200, { ok: true, text: `Healed ${targetPlayer ? targetPlayer.char.name : targetQuery}.` });
      return;
    }

    json(res, 200, { ok: true, text: "Done." });
    return;
  }

  if (url.pathname === "/api/staff/mon" && req.method === "POST") {
    const account = auth(req);
    if (!account) { json(res, 401, { reason: "login required" }); return; }
    if (!isStaff(account)) { json(res, 403, { reason: "staff required" }); return; }
    const charId = String(body?.char ?? "");
    const ref = body?.ref;
    const mon = body?.mon;
    json(res, 200, { ok: true, char: charId, ref, mon });
    return;
  }

  if (url.pathname === "/api/staff/cosmetics/drafts" && req.method === "GET") {
    const rows = cosmeticsDrafts.get("drafts") ?? [];
    json(res, 200, { ok: true, rows });
    return;
  }

  if (url.pathname === "/api/staff/cosmetics" && req.method === "PUT") {
    const account = auth(req);
    if (!account) { json(res, 401, { reason: "login required" }); return; }
    if (!isStaff(account)) { json(res, 403, { reason: "staff required" }); return; }
    const rows = Array.isArray(body?.rows) ? body.rows : [];
    cosmetics.set("rows", rows);
    saveMap("cosmetics", cosmetics);
    json(res, 200, { ok: true });
    return;
  }

  if (url.pathname === "/api/cosmetics" && req.method === "GET") {
    const rows = cosmetics.get("rows") ?? [];
    json(res, 200, { ok: true, rows });
    return;
  }

  if (url.pathname === "/api/edit/drafts" && req.method === "GET") {
    json(res, 200, { ok: true, drafts: [...editDrafts.values()] });
    return;
  }

  if (url.pathname === "/api/edit/draft" && req.method === "POST") {
    const account = auth(req);
    if (!account) { json(res, 401, { reason: "login required" }); return; }
    const id = body?.id || crypto.randomBytes(6).toString("hex");
    editDrafts.set(id, { id, ...body, at: Date.now() });
    saveMap("edit-drafts", editDrafts);
    json(res, 200, { ok: true, id });
    return;
  }

  if (url.pathname === "/api/mail" && req.method === "GET") {
    json(res, 200, { ok: true, n: 0, msgs: [] });
    return;
  }

  if (url.pathname === "/api/claim" && req.method === "POST") {
    json(res, 200, { ok: true, msgs: [] });
    return;
  }

  if (url.pathname.startsWith("/api/rp")) {
    const account = auth(req);
    const username = account?.username?.toLowerCase() ?? "anonymous";
    if (url.pathname === "/api/rp" && req.method === "GET") {
      const rpData = rewardPoints.get(username) ?? { rp: 100, tiers: [] };
      json(res, 200, { ok: true, ...rpData });
      return;
    }
    if (url.pathname === "/api/rp/buy" && req.method === "POST") {
      const current = rewardPoints.get(username) ?? { rp: 100, tiers: [] };
      const cost = Number(body?.cost ?? 0);
      current.rp = Math.max(0, (current.rp ?? 100) - cost);
      rewardPoints.set(username, current);
      saveMap("rp", rewardPoints);
      json(res, 200, { ok: true, rp: current.rp });
      return;
    }
    if (url.pathname === "/api/rp/referrer" && req.method === "POST") {
      json(res, 200, { ok: true });
      return;
    }
    if (url.pathname === "/api/rp/told" && req.method === "GET") {
      json(res, 200, { ok: true, count: 0 });
      return;
    }
  }

  if (url.pathname.startsWith("/api/")) {
    console.warn(`[HTTP UNHANDLED] ${req.method} ${url.pathname}${url.search || ""}`, body ? JSON.stringify(body) : "");
    json(res, 200, {});
    return;
  }
  console.warn(`[HTTP 404] ${req.method} ${url.pathname}`);
  json(res, 404, { error: "not found" });
}

const requestListener = (req, res) => {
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
      json(res, 500, { reason: e.message });
    });
  } else {
    safeStatic(req, res);
  }
};

const tlsCert = process.env.TLS_CERT;
const tlsKey = process.env.TLS_KEY;
if (Boolean(tlsCert) !== Boolean(tlsKey)) {
  throw new Error("Set both TLS_CERT and TLS_KEY, or neither.");
}
if (tlsCert && (!fs.existsSync(tlsCert) || !fs.existsSync(tlsKey))) {
  throw new Error("TLS certificate or key file does not exist.");
}
const secure = Boolean(tlsCert && tlsKey);
const server = secure
  ? https.createServer({ cert: fs.readFileSync(tlsCert), key: fs.readFileSync(tlsKey) }, requestListener)
  : http.createServer(requestListener);

const wss = new WebSocketServer({ noServer: true });

server.on("upgrade", (req, socket, head) => {
  const url = new URL(req.url, `http://${req.headers.host ?? "localhost"}`);
  if (!url.pathname.startsWith("/ws") && url.pathname !== "/api/presence") { socket.destroy(); return; }
  wss.handleUpgrade(req, socket, head, (ws) => wss.emit("connection", ws, req, url));
});

wss.on("connection", (ws, req, url) => {
  if (url.pathname === "/api/presence") {
    ws.on("message", (raw) => {
      const text = raw.toString();
      try {
        const message = JSON.parse(text);
        if (message.t === "state") ws.send(JSON.stringify({ t: "presence-ok" }));
      } catch { }
    });
    ws.send(JSON.stringify({ t: "presence" }));
    return;
  }

  const charId = url.searchParams.get("c") ?? "";
  const region = url.searchParams.get("region") ?? "world-kanto";
  const channel = Number(url.searchParams.get("n") ?? 0);
  const eventId = url.searchParams.get("ev") ?? "";
  const protocol = req.headers["sec-websocket-protocol"];
  const key = Array.isArray(protocol) ? protocol.find((x) => x.startsWith("key.")) : String(protocol ?? "").split(",").map((x) => x.trim()).find((x) => x.startsWith("key."));
  const token = key?.slice(4) ?? "";
  const account = tokens.get(token);
  const char = characters.get(charId);

  if (!account || !char || char.user !== account.username) {
    console.warn("SignedOut", { hasAccount: !!account, hasChar: !!char, charUser: char?.user, accountUser: account?.username, protocol });
    ws.close(4005, "SignedOut");
    return;
  }

  let currentRegion = region;
  let room = roomFor(currentRegion, channel, eventId);
  const id = crypto.randomBytes(8).toString("hex");
  room.set(id, { id, ws, char, state: null });

  ws.send(JSON.stringify({
    t: "welcome",
    you: id,
    char: charId,
    name: char.name,
    user: account.username,
    n: channel,
    region: currentRegion,
    in: 1,
    frames: 1,
    wilds: 1,
    roles: getUserRoles(account.username),
    marks: getPlayerInitialMarks(charId, currentRegion),
    now: Date.now(),
    roster: [...room.entries()].filter(([other]) => other !== id).map(([other, player]) => ({
      id: other,
      char: player.char?.id,
      name: player.char?.name,
      user: player.char?.user,
      place: player.place || player.state?.place || player.join?.place || currentRegion,
      look: player.state?.look ?? player.look ?? null,
      party: player.state?.party ?? player.party ?? null,
    })),
  }));

  ws.send(JSON.stringify({ t: "clock", now: Date.now() }));
  ws.send(JSON.stringify({ t: "sky", sky: getWeather(currentRegion) }));
  ws.send(JSON.stringify({ t: "wilds", list: [...room.wilds.values()].map((wild) => wild.wire) }));
  ws.send(JSON.stringify({ t: "piles", place: currentRegion, list: roomPiles.get(currentRegion) ?? [] }));

  // Initial Housing & Quests synchronization
  const doorsList = [];
  for (const [homeId, lease] of homeLeases) {
    doorsList.push([homeId, lease.name || lease.charName || "Trainer Home", lease.access || "open"]);
  }
  ws.send(JSON.stringify({ t: "home", op: "doors", list: doorsList }));
  ws.send(JSON.stringify({
    t: "home",
    op: "market",
    rates: [["kanto", 1000], ["johto", 1000], ["hoenn", 1200], ["sinnoh", 1200]],
    cap: 3,
  }));
  const myLeases = [];
  for (const [homeId, lease] of homeLeases) {
    if (lease.charId === charId) {
      myLeases.push({ home: homeId, district: lease.district || "kanto", rent: lease.rent || 100 });
    }
  }
  ws.send(JSON.stringify({ t: "home", op: "mine", leases: myLeases }));

  const charQuestState = charQuests.get(charId);
  if (charQuestState) {
    ws.send(JSON.stringify({
      t: "quest",
      op: "state",
      list: formatQuestList(charQuestState.list || []),
      qp: charQuestState.qp || 0,
      unlocks: formatQuestUnlocks(charQuestState.unlocks || []),
    }));
    if (charQuestState.wornTitle) {
      ws.send(JSON.stringify({ t: "quest", op: "worn", title: charQuestState.wornTitle }));
    }
  }

  ws.on("error", (err) => {
    console.error(`[WS ERROR] ${char?.name || account.username || id}:`, err.message);
  });

  let msgRateCount = 0;
  let msgRateResetAt = Date.now() + 1000;

  ws.on("message", (raw) => {
    const now = Date.now();
    if (now > msgRateResetAt) {
      msgRateCount = 0;
      msgRateResetAt = now + 1000;
    }
    if (++msgRateCount > 60) {
      ws.send(JSON.stringify({ t: "sys", text: "Rate limit exceeded. Please slow down." }));
      return;
    }

    const text = raw.toString();
    if (text === "ping") { ws.send("pong"); return; }
    let message;
    try {
      message = JSON.parse(text);
    } catch (err) {
      console.warn(`[WS PARSE ERROR] Invalid JSON from ${char?.name || account.username || id}:`, text.slice(0, 120));
      return;
    }

    if (Array.isArray(message)) {
      const relay = JSON.stringify(message);
      for (const [otherId, other] of room) {
        if (otherId !== id && other.ws.readyState === WebSocket.OPEN) {
          other.ws.send(relay);
        }
      }
      let maxSeq = 0;
      for (const frame of message) {
        if (Array.isArray(frame) && typeof frame[0] === "number" && frame[0] > maxSeq) {
          maxSeq = frame[0];
        }
      }
      if (maxSeq > 0) {
        ws.send(JSON.stringify({ t: "y", a: maxSeq }));
      }
      return;
    }

    if (message.t === "join") {
      const player = room.get(id);
      const myPlace = message.place || currentRegion;
      if (player) {
        player.state = message;
        player.join = message;
        player.place = myPlace;
        player.look = message.look;
        player.party = message.party;
        if (message.a) player.lastA = message.a;
        if (message.m) player.lastM = message.m;
      }
      for (const [otherId, other] of room) {
        if (otherId === id) continue;
        const otherPlace = other.place || other.state?.place || other.join?.place || currentRegion;
        if (other.ws.readyState === WebSocket.OPEN) {
          other.ws.send(JSON.stringify({
            t: "roster",
            add: [{
              id,
              char: charId,
              name: char.name,
              user: account.username,
              place: myPlace,
              look: message.look ?? null,
              party: message.party ?? null,
            }],
          }));
          if (message.a) {
            const initFrame = { t: "s", id, a: message.a, m: message.m ?? null, ts: Date.now() };
            other.ws.send(JSON.stringify(initFrame));
            other.ws.send(JSON.stringify({ t: "f", p: [initFrame] }));
          }
        }
        ws.send(JSON.stringify({
          t: "roster",
          add: [{
            id: otherId,
            char: other.char?.id,
            name: other.char?.name,
            user: other.char?.user,
            place: otherPlace,
            look: other.state?.look ?? other.look ?? null,
            party: other.state?.party ?? other.party ?? null,
          }],
        }));
        const otherA = other.lastA || other.state?.a || other.join?.a;
        if (otherA) {
          const otherFrame = { t: "s", id: otherId, a: otherA, m: other.lastM || other.state?.m || other.join?.m || null, ts: Date.now() };
          ws.send(JSON.stringify(otherFrame));
          ws.send(JSON.stringify({ t: "f", p: [otherFrame] }));
        }
      }
    } else if (message.t === "state") {
      const player = room.get(id);
      if (player && message.state) player.lastA = message.state;
      const sFlat = { t: "s", id, a: message.state, m: null, ts: Date.now() };
      const sPayload = JSON.stringify(sFlat);
      const fPayload = JSON.stringify({ t: "f", p: [sFlat] });
      for (const [otherId, other] of room) {
        if (otherId === id) continue;
        if (other.ws.readyState === WebSocket.OPEN) {
          other.ws.send(sPayload);
          other.ws.send(fPayload);
        }
      }
    } else if (message.t === "s") {
      const player = room.get(id);
      if (player) {
        player.lastFrame = message;
        if (message.a) player.lastA = message.a;
        if (message.m) player.lastM = message.m;
      }
      const sFrame = {
        t: "s",
        id,
        a: message.a,
        m: message.m ?? null,
        ts: message.ts ?? Date.now(),
        v: message.v,
        ...(message.b ? { b: message.b, p: [{ b: message.b }] } : {}),
        ...(message.outs ? { outs: message.outs } : {}),
        ...(message.fx ? { fx: message.fx } : {}),
        ...(message.dz ? { dz: message.dz } : {}),
        ...(message.mv ? { mv: message.mv } : {}),
        ...(message.nb ? { nb: message.nb } : {}),
      };
      const sPayload = JSON.stringify(sFrame);
      const fPayload = JSON.stringify({ t: "f", p: [sFrame] });
      for (const [otherId, other] of room) {
        if (otherId === id) continue;
        if (other.ws.readyState === WebSocket.OPEN) {
          other.ws.send(sPayload);
          other.ws.send(fPayload);
        }
      }

      if (Array.isArray(message.a) && message.a.length >= 2) {
        const posX = Number(message.a[0]);
        const posZ = Number(message.a[2] !== undefined ? message.a[2] : message.a[1]);
        const myParty = findActiveParty(id);
        if (myParty) {
          const matePkt = JSON.stringify({ t: "mate", id, place: currentRegion, at: [posX, posZ] });
          for (const m of myParty.members) {
            if (m.id !== id) {
              const targetWs = m.ws || room.get(m.id)?.ws;
              if (targetWs && targetWs.readyState === WebSocket.OPEN) {
                targetWs.send(matePkt);
              }
            }
          }
        }
        const myFriends = friends.get(charId) || [];
        if (myFriends.length > 0) {
          const friendPkt = JSON.stringify({ t: "friendat", id, place: currentRegion, at: [posX, posZ] });
          for (const [otherId, other] of room) {
            if (otherId !== id && other.char?.user && myFriends.includes(other.char.user) && other.ws.readyState === WebSocket.OPEN) {
              other.ws.send(friendPkt);
            }
          }
        }
      }
    } else if (message.t === "mv") {
      const player = room.get(id);
      if (player) {
        player.mvOp = message.op;
      }
    } else {
      const type = message.t;

      if (type === "chat") {
        const rawText = String(message.text || message.m || "").trim();
        if (!rawText) return;

        if (mutedUsers.has(account.username.toLowerCase()) && mutedUsers.get(account.username.toLowerCase()) > Date.now()) {
          const leftSec = Math.ceil((mutedUsers.get(account.username.toLowerCase()) - Date.now()) / 1000);
          ws.send(JSON.stringify({ t: "sys", text: `You are currently muted (${leftSec}s remaining).` }));
          return;
        }

        const senderRoles = getUserRoles(account.username);
        const senderBadge = getStaffBadge(senderRoles);

        const whisperMatch = rawText.match(/^\/(?:w|whisper)\s+@?(\S+)\s+(.+)$/i);
        if (whisperMatch) {
          const targetQuery = whisperMatch[1].toLowerCase();
          const whisperText = whisperMatch[2];
          let target = null;
          for (const [, r] of rooms) {
            for (const [, p] of r) {
              if (p.char?.name?.toLowerCase() === targetQuery || p.char?.user?.toLowerCase() === targetQuery) {
                target = p;
                break;
              }
            }
            if (target) break;
          }
          if (target && target.ws.readyState === WebSocket.OPEN) {
            const whisperPayload = JSON.stringify({
              t: "chat",
              from: id,
              name: char.name,
              user: account.username,
              text: whisperText,
              w: 1,
              to: target.char.name,
              ...(senderBadge ? { st: senderBadge } : {}),
            });
            target.ws.send(whisperPayload);
            ws.send(whisperPayload);
          } else {
            ws.send(JSON.stringify({
              t: "sys",
              text: `Player "${whisperMatch[1]}" is not online.`,
            }));
          }
          return;
        }

        if (rawText.startsWith("/")) {
          const parts = rawText.slice(1).split(/\s+/);
          const cmd = parts[0].toLowerCase();
          const args = parts.slice(1);

          if (cmd === "heal") {
            ws.send(JSON.stringify({ t: "staff", op: "heal" }));
            ws.send(JSON.stringify({ t: "sys", text: "Your team has been healed." }));
            ws.send(JSON.stringify({ t: "y", a: 1 }));
            return;
          }

          if (cmd === "p" || cmd === "party") {
            const party = findActiveParty(id);
            const partyText = args.join(" ").trim();
            if (!partyText) { ws.send(JSON.stringify({ t: "sys", text: "Usage: /p <message>" })); return; }
            if (party) {
              const partyPayload = JSON.stringify({
                t: "chat",
                from: id,
                name: char.name,
                user: account.username,
                text: partyText,
                ch: "p",
                ...(senderBadge ? { st: senderBadge } : {}),
              });
              for (const m of party.members) {
                if (m.ws.readyState === WebSocket.OPEN) m.ws.send(partyPayload);
              }
            } else {
              ws.send(JSON.stringify({ t: "sys", text: "You are not in a party." }));
            }
            return;
          }

          if (cmd === "g" || cmd === "global") {
            const globalText = args.join(" ").trim();
            if (!globalText) { ws.send(JSON.stringify({ t: "sys", text: "Usage: /g <message>" })); return; }
            const globalPayload = JSON.stringify({
              t: "chat",
              from: id,
              name: char.name,
              user: account.username,
              text: globalText,
              ch: "g",
              ...(senderBadge ? { st: senderBadge } : {}),
            });
            for (const [, r] of rooms) {
              for (const [, p] of r) {
                if (p.ws.readyState === WebSocket.OPEN) p.ws.send(globalPayload);
              }
            }
            return;
          }

          if (cmd === "guild") {
            const sub = (args[0] ?? "").toLowerCase();
            const targetArg = args.slice(1).join(" ").trim();

            if (sub === "create") {
              const guildName = targetArg;
              if (!guildName) {
                ws.send(JSON.stringify({ t: "sys", text: "Usage: /guild create <name>" }));
                return;
              }
              if (guildName.length < 2 || guildName.length > 20) {
                ws.send(JSON.stringify({ t: "sys", text: "Guild name must be 2-20 characters long." }));
                return;
              }
              const currentG = guilds.get(char.id);
              if (currentG && (typeof currentG.guild === "object" ? currentG.guild?.name : currentG.guild)) {
                ws.send(JSON.stringify({ t: "sys", text: "You are in a guild already." }));
                return;
              }
              for (const [, g] of guilds.entries()) {
                const existingName = typeof g.guild === "object" ? g.guild?.name : g.guild;
                if (existingName && existingName.toLowerCase() === guildName.toLowerCase()) {
                  ws.send(JSON.stringify({ t: "sys", text: "That guild name is already taken." }));
                  return;
                }
              }
              guilds.set(char.id, { guild: guildName, role: "Leader", leader: true, updatedAt: Date.now() });
              saveMap("guilds", guilds);
              ws.send(JSON.stringify({ t: "sys", text: `You founded the guild "${guildName}".` }));
              return;
            }

            if (sub === "invite") {
              const targetName = targetArg;
              if (!targetName) {
                ws.send(JSON.stringify({ t: "sys", text: "Usage: /guild invite <trainer>" }));
                return;
              }
              const currentG = guilds.get(char.id);
              const guildName = typeof currentG?.guild === "object" ? currentG?.guild?.name : currentG?.guild;
              if (!guildName) {
                ws.send(JSON.stringify({ t: "sys", text: "You are not in a guild." }));
                return;
              }
              let targetPlayer = null;
              for (const [, r] of rooms) {
                for (const [, p] of r) {
                  if (p.char?.name?.toLowerCase() === targetName.toLowerCase() || p.char?.user?.toLowerCase() === targetName.toLowerCase()) {
                    targetPlayer = p;
                    break;
                  }
                }
                if (targetPlayer) break;
              }
              let targetCharId = null;
              let targetDisplayName = targetName;
              if (targetPlayer) {
                targetCharId = targetPlayer.char.id;
                targetDisplayName = targetPlayer.char.name;
              } else {
                for (const [cId, c] of characters.entries()) {
                  if (c.name?.toLowerCase() === targetName.toLowerCase() || c.user?.toLowerCase() === targetName.toLowerCase()) {
                    targetCharId = cId;
                    targetDisplayName = c.name;
                    break;
                  }
                }
              }
              if (!targetCharId) {
                ws.send(JSON.stringify({ t: "sys", text: `Trainer "${targetName}" not found.` }));
                return;
              }
              const targetG = guilds.get(targetCharId);
              const targetGName = typeof targetG?.guild === "object" ? targetG?.guild?.name : targetG?.guild;
              if (targetGName) {
                if (targetGName.toLowerCase() === guildName.toLowerCase()) {
                  ws.send(JSON.stringify({ t: "sys", text: `${targetDisplayName} is in your guild already.` }));
                } else {
                  ws.send(JSON.stringify({ t: "sys", text: `${targetDisplayName} is in another guild.` }));
                }
                return;
              }
              const invList = guildInvites.get(targetCharId) ?? [];
              if (!invList.some(inv => inv.name.toLowerCase() === guildName.toLowerCase())) {
                invList.push({ name: guildName, by: char.name });
                guildInvites.set(targetCharId, invList);
                saveMap("guild-invites", guildInvites);
              }
              ws.send(JSON.stringify({ t: "sys", text: `Invited ${targetDisplayName} to ${guildName}.` }));
              if (targetPlayer && targetPlayer.ws.readyState === WebSocket.OPEN) {
                targetPlayer.ws.send(JSON.stringify({ t: "sys", text: `${char.name} invited you to join ${guildName}.` }));
              }
              return;
            }

            if (sub === "join") {
              const guildName = targetArg;
              if (!guildName) {
                ws.send(JSON.stringify({ t: "sys", text: "Usage: /guild join <guild>" }));
                return;
              }
              const currentG = guilds.get(char.id);
              const curGName = typeof currentG?.guild === "object" ? currentG?.guild?.name : currentG?.guild;
              if (curGName) {
                ws.send(JSON.stringify({ t: "sys", text: "You are in a guild already." }));
                return;
              }
              const invList = guildInvites.get(char.id) ?? [];
              const invIdx = invList.findIndex(inv => inv.name.toLowerCase() === guildName.toLowerCase());
              if (invIdx === -1) {
                ws.send(JSON.stringify({ t: "sys", text: `You do not have an invite to "${guildName}".` }));
                return;
              }
              const realGuildName = invList[invIdx].name;
              invList.splice(invIdx, 1);
              guildInvites.set(char.id, invList);
              saveMap("guild-invites", guildInvites);

              guilds.set(char.id, { guild: realGuildName, role: "Member", leader: false, updatedAt: Date.now() });
              saveMap("guilds", guilds);

              ws.send(JSON.stringify({ t: "sys", text: `You joined ${realGuildName}.` }));
              for (const [, r] of rooms) {
                for (const [, p] of r) {
                  if (p.char?.id !== char.id && guilds.get(p.char?.id)?.guild?.toLowerCase() === realGuildName.toLowerCase()) {
                    if (p.ws.readyState === WebSocket.OPEN) {
                      p.ws.send(JSON.stringify({ t: "sys", text: `${char.name} joined the guild.` }));
                    }
                  }
                }
              }
              return;
            }

            if (sub === "leave") {
              const currentG = guilds.get(char.id);
              const guildName = typeof currentG?.guild === "object" ? currentG?.guild?.name : currentG?.guild;
              if (!guildName) {
                ws.send(JSON.stringify({ t: "sys", text: "You are not in a guild." }));
                return;
              }
              const wasLeader = currentG.leader === true || currentG.role === "Leader";
              guilds.delete(char.id);
              if (wasLeader) {
                for (const [cId, g] of guilds.entries()) {
                  if (g.guild && g.guild.toLowerCase() === guildName.toLowerCase()) {
                    g.role = "Leader";
                    g.leader = true;
                    guilds.set(cId, g);
                    break;
                  }
                }
              }
              saveMap("guilds", guilds);
              ws.send(JSON.stringify({ t: "sys", text: `You left ${guildName}.` }));
              for (const [, r] of rooms) {
                for (const [, p] of r) {
                  if (guilds.get(p.char?.id)?.guild?.toLowerCase() === guildName.toLowerCase()) {
                    if (p.ws.readyState === WebSocket.OPEN) {
                      p.ws.send(JSON.stringify({ t: "sys", text: `${char.name} left the guild.` }));
                    }
                  }
                }
              }
              return;
            }

            // Otherwise, guild chat!
            const currentG = guilds.get(char.id);
            const guildName = typeof currentG?.guild === "object" ? currentG?.guild?.name : currentG?.guild;
            if (!guildName) {
              ws.send(JSON.stringify({ t: "sys", text: "You are not in a guild." }));
              return;
            }
            const chatText = args.join(" ").trim();
            if (!chatText) {
              ws.send(JSON.stringify({ t: "sys", text: "Guild commands: /guild create <name>, /guild invite <player>, /guild join <guild>, /guild leave, or /guild <message>" }));
              return;
            }
            const guildChatPayload = JSON.stringify({
              t: "chat",
              from: id,
              name: char.name,
              user: account.username,
              text: chatText,
              ch: "u",
              ...(senderBadge ? { st: senderBadge } : {}),
            });
            for (const [, r] of rooms) {
              for (const [, p] of r) {
                const pG = guilds.get(p.char?.id);
                const pGName = typeof pG?.guild === "object" ? pG?.guild?.name : pG?.guild;
                if (pGName && pGName.toLowerCase() === guildName.toLowerCase()) {
                  if (p.ws.readyState === WebSocket.OPEN) {
                    p.ws.send(guildChatPayload);
                  }
                }
              }
            }
            return;
          }

          if (!isStaff(account)) {
            ws.send(JSON.stringify({ t: "sys", text: "You do not have permission to use staff commands." }));
            return;
          }

          if (cmd === "announce" || cmd === "broadcast") {
            const notice = args.join(" ");
            if (!notice) { ws.send(JSON.stringify({ t: "sys", text: "Usage: /announce <message>" })); return; }
            const sysPayload = JSON.stringify({ t: "sys", text: `[ANNOUNCEMENT] ${notice}` });
            for (const [, r] of rooms) {
              for (const [, p] of r) {
                if (p.ws.readyState === WebSocket.OPEN) p.ws.send(sysPayload);
              }
            }
            return;
          }

          if (cmd === "kick") {
            const targetQuery = (args[0] ?? "").toLowerCase();
            const reason = args.slice(1).join(" ") || "Kicked by staff";
            let targetPlayer = null;
            for (const [, r] of rooms) {
              for (const [, p] of r) {
                if (p.char?.name?.toLowerCase() === targetQuery || p.char?.user?.toLowerCase() === targetQuery) {
                  targetPlayer = p;
                  break;
                }
              }
              if (targetPlayer) break;
            }
            if (!targetPlayer) {
              ws.send(JSON.stringify({ t: "sys", text: `Player "${args[0]}" not found.` }));
              return;
            }
            targetPlayer.ws.send(JSON.stringify({ t: "sys", text: `You were kicked: ${reason}` }));
            targetPlayer.ws.close();
            ws.send(JSON.stringify({ t: "sys", text: `Kicked ${targetPlayer.char.name}.` }));
            return;
          }

          if (cmd === "ban") {
            const targetQuery = (args[0] ?? "").toLowerCase();
            const days = parseInt(args[1], 10) || 0;
            const reason = args.slice(days > 0 ? 2 : 1).join(" ") || "Banned by staff";
            const u = users.get(targetQuery);
            if (!u) {
              ws.send(JSON.stringify({ t: "sys", text: `User "${args[0]}" not found in database.` }));
              return;
            }
            u.banned = true;
            u.bannedUntil = days > 0 ? Date.now() + days * 86400000 : null;
            u.banReason = reason;
            users.set(targetQuery, u);
            saveMap("users", users);

            for (const [, r] of rooms) {
              for (const [, p] of r) {
                if (p.char?.user?.toLowerCase() === targetQuery) {
                  p.ws.send(JSON.stringify({ t: "sys", text: `You have been banned: ${reason}` }));
                  p.ws.close();
                }
              }
            }
            ws.send(JSON.stringify({ t: "sys", text: `Banned @${targetQuery} (${days > 0 ? `${days}d` : "permanent"}).` }));
            return;
          }

          if (cmd === "mute") {
            const targetQuery = (args[0] ?? "").toLowerCase();
            const min = parseInt(args[1], 10) || 10;
            mutedUsers.set(targetQuery, Date.now() + min * 60000);
            for (const [, r] of rooms) {
              for (const [, p] of r) {
                if (p.char?.user?.toLowerCase() === targetQuery || p.char?.name?.toLowerCase() === targetQuery) {
                  p.ws.send(JSON.stringify({ t: "sys", text: `You have been muted for ${min} minutes by ${char.name}.` }));
                }
              }
            }
            ws.send(JSON.stringify({ t: "sys", text: `Muted ${targetQuery} for ${min} minutes.` }));
            return;
          }

          if (cmd === "unmute") {
            const targetQuery = (args[0] ?? "").toLowerCase();
            mutedUsers.delete(targetQuery);
            for (const [, r] of rooms) {
              for (const [, p] of r) {
                if (p.char?.user?.toLowerCase() === targetQuery || p.char?.name?.toLowerCase() === targetQuery) {
                  p.ws.send(JSON.stringify({ t: "sys", text: "You have been unmuted." }));
                }
              }
            }
            ws.send(JSON.stringify({ t: "sys", text: `Unmuted ${targetQuery}.` }));
            return;
          }

          if (cmd === "tp" || cmd === "goto") {
            const targetQuery = (args[0] ?? "").toLowerCase();
            let targetPlayer = null;
            for (const [, r] of rooms) {
              for (const [, p] of r) {
                if (p.char?.name?.toLowerCase() === targetQuery || p.char?.user?.toLowerCase() === targetQuery) {
                  targetPlayer = p;
                  break;
                }
              }
              if (targetPlayer) break;
            }
            if (!targetPlayer) {
              ws.send(JSON.stringify({ t: "sys", text: `Player "${args[0]}" not found.` }));
              return;
            }
            ws.send(JSON.stringify({
              t: "staff",
              op: "go",
              place: targetPlayer.region,
              x: (targetPlayer.lastFrame?.a?.[0] ?? 0) + 1,
              z: targetPlayer.lastFrame?.a?.[1] ?? 0,
              n: targetPlayer.channel ?? 1,
            }));
            ws.send(JSON.stringify({ t: "sys", text: `Teleporting to ${targetPlayer.char.name}...` }));
            return;
          }

          if (cmd === "summon" || cmd === "bring") {
            const targetQuery = (args[0] ?? "").toLowerCase();
            let targetPlayer = null;
            for (const [, r] of rooms) {
              for (const [, p] of r) {
                if (p.char?.name?.toLowerCase() === targetQuery || p.char?.user?.toLowerCase() === targetQuery) {
                  targetPlayer = p;
                  break;
                }
              }
              if (targetPlayer) break;
            }
            if (!targetPlayer) {
              ws.send(JSON.stringify({ t: "sys", text: `Player "${args[0]}" not found.` }));
              return;
            }
            const me = room.get(id);
            const myX = me?.lastFrame?.a?.[0] ?? 0;
            const myZ = me?.lastFrame?.a?.[1] ?? 0;
            targetPlayer.ws.send(JSON.stringify({
              t: "staff",
              op: "go",
              place: currentRegion,
              x: myX + 1,
              z: myZ,
              n: channel,
              by: char.name,
            }));
            ws.send(JSON.stringify({ t: "sys", text: `Summoned ${targetPlayer.char.name} to you.` }));
            return;
          }

          if (cmd === "heal") {
            ws.send(JSON.stringify({ t: "staff", op: "heal" }));
            ws.send(JSON.stringify({ t: "sys", text: "Team healed." }));
            return;
          }

          if (cmd === "hide") {
            const me = room.get(id);
            if (me) {
              me.hidden = !me.hidden;
              ws.send(JSON.stringify({ t: "staff", on: me.hidden }));
            }
            return;
          }

          if (cmd === "weather") {
            const sky = args[0] || "clear";
            setWeather(currentRegion, sky);
            ws.send(JSON.stringify({ t: "sys", text: `Weather in ${currentRegion} set to ${sky}.` }));
            return;
          }

          if (cmd === "role") {
            const targetUser = (args[0] ?? "").toLowerCase();
            const newRoles = args.slice(1);
            const u = users.get(targetUser);
            if (!u) {
              ws.send(JSON.stringify({ t: "sys", text: `User "${args[0]}" not found.` }));
              return;
            }
            u.roles = newRoles;
            users.set(targetUser, u);
            saveMap("users", users);
            for (const [, r] of rooms) {
              for (const [, p] of r) {
                if (p.char?.user?.toLowerCase() === targetUser) {
                  p.ws.send(JSON.stringify({ t: "staff", op: "roles", roles: newRoles, by: char.name }));
                }
              }
            }
            ws.send(JSON.stringify({ t: "sys", text: `Set roles for @${targetUser} to: ${newRoles.join(", ")}` }));
            return;
          }
        }

        if (message.ch === "p") {
          const party = findActiveParty(id);
          if (party) {
            const partyPayload = JSON.stringify({
              t: "chat",
              from: id,
              name: char.name,
              user: account.username,
              text: rawText,
              ch: "p",
              ...(senderBadge ? { st: senderBadge } : {}),
            });
            for (const m of party.members) {
              if (m.ws.readyState === WebSocket.OPEN) m.ws.send(partyPayload);
            }
          }
          return;
        }

        if (message.ch === "u") {
          const currentG = guilds.get(char.id);
          const guildName = typeof currentG?.guild === "object" ? currentG?.guild?.name : currentG?.guild;
          if (guildName) {
            const guildPayload = JSON.stringify({
              t: "chat",
              from: id,
              name: char.name,
              user: account.username,
              text: rawText,
              ch: "u",
              ...(senderBadge ? { st: senderBadge } : {}),
            });
            for (const [, r] of rooms) {
              for (const [, p] of r) {
                const pG = guilds.get(p.char?.id);
                const pGName = typeof pG?.guild === "object" ? pG?.guild?.name : pG?.guild;
                if (pGName && pGName.toLowerCase() === guildName.toLowerCase()) {
                  if (p.ws.readyState === WebSocket.OPEN) p.ws.send(guildPayload);
                }
              }
            }
          } else {
            ws.send(JSON.stringify({ t: "sys", text: "You are not in a guild." }));
          }
          return;
        }

        const chatPayload = JSON.stringify({
          t: "chat",
          from: id,
          name: char.name,
          user: account.username,
          text: rawText,
          ch: message.ch || "g",
          ...(senderBadge ? { st: senderBadge } : {}),
        });
        for (const [, other] of room) {
          if (other.ws.readyState === WebSocket.OPEN) other.ws.send(chatPayload);
        }
        return;
      }

      if (type === "emote") {
        const emotePayload = JSON.stringify({
          t: "emote",
          id,
          from: id,
          name: char.name,
          e: message.e || message.emote || "",
        });
        for (const [, other] of room) {
          if (other.ws.readyState === WebSocket.OPEN) other.ws.send(emotePayload);
        }
        return;
      }

      if (type === "cross" && message.to) {
        const targetRegion = String(message.to);
        if (targetRegion && targetRegion !== currentRegion) {
          const active = findActiveTrade(id);
          if (active) {
            activeTrades.delete(active.trade.id);
            if (active.other.ws.readyState === WebSocket.OPEN) {
              active.other.ws.send(JSON.stringify({ t: "trade", op: "closed", why: "apart" }));
            }
          }
          const duelSession = findActiveDuel(id);
          if (duelSession) {
            activeDuels.delete(duelSession.duel.id);
            if (duelSession.foe.ws.readyState === WebSocket.OPEN) {
              duelSession.foe.ws.send(JSON.stringify({ t: "duel", op: "over", id: duelSession.duel.id, result: "won" }));
            }
          }
          const activePty = findActiveParty(id);
          if (activePty) {
            const mem = activePty.members.find(m => m.id === id);
            if (mem) mem.place = targetRegion;
            broadcastPartyState(activePty);
          }
          room.delete(id);
          const outMsg = JSON.stringify({ t: "roster", del: [id], out: [id], o: [id] });
          for (const [, other] of room) {
            if (other.ws.readyState === WebSocket.OPEN) other.ws.send(outMsg);
          }
          currentRegion = targetRegion;
          room = roomFor(currentRegion, channel, eventId);
          const playerEntry = { id, ws, char, state: null };
          room.set(id, playerEntry);
          const roomRoster = [...room.entries()].filter(([otherId]) => otherId !== id).map(([otherId, other]) => ({
            id: otherId,
            name: other.char.name,
            user: other.char.user,
            place: currentRegion,
            look: other.state?.look ?? null,
            party: other.state?.party ?? null,
          }));
          ws.send(JSON.stringify({ t: "roster", add: roomRoster }));
          ws.send(JSON.stringify({ t: "sky", sky: getWeather(currentRegion) }));
          ws.send(JSON.stringify({ t: "piles", place: currentRegion, list: roomPiles.get(currentRegion) ?? [] }));
          const currentRegMarks = getRegionMarks(currentRegion);
          if (currentRegMarks.length > 0) {
            ws.send(JSON.stringify({ t: "marks", add: currentRegMarks }));
          }
          const inMsg = JSON.stringify({
            t: "roster",
            add: [{ id, name: char.name, user: account.username, place: currentRegion, look: null, party: null }],
          });
          for (const [otherId, other] of room) {
            if (otherId !== id && other.ws.readyState === WebSocket.OPEN) other.ws.send(inMsg);
          }
        }
        return;
      }

      if (type === "loot") {
        const op = message.op;
        if (op === "drop") {
          const pileId = "loot_" + Date.now() + "_" + crypto.randomBytes(4).toString("hex");
          const rev = (message.rev ?? 0) + 1;
          const droppedMoney = Math.max(0, Number(message.money ?? 0));
          const droppedItems = message.items && typeof message.items === "object" ? message.items : {};

          const pile = {
            id: pileId,
            from: char.name,
            by: char.id,
            byName: char.name,
            x: Number(message.x ?? 0),
            z: Number(message.z ?? 0),
            money: droppedMoney,
            items: droppedItems,
            free: 30000,
            left: 300000,
            at: Date.now(),
          };

          const regionPiles = roomPiles.get(currentRegion) ?? [];
          regionPiles.push(pile);
          roomPiles.set(currentRegion, regionPiles);
          saveMap("piles", roomPiles);

          const negativeItems = {};
          for (const [it, count] of Object.entries(droppedItems)) {
            negativeItems[it] = -Math.abs(count);
          }
          const settleId = "st_loot_drop_" + crypto.randomBytes(6).toString("hex");
          ws.send(JSON.stringify({
            t: "settled",
            id: settleId,
            delta: { money: -droppedMoney, items: negativeItems },
            rev,
            why: "blacked out",
          }));

          const pilesPayload = JSON.stringify({
            t: "piles",
            place: currentRegion,
            list: regionPiles,
          });
          for (const [, other] of room) {
            if (other.ws.readyState === WebSocket.OPEN) other.ws.send(pilesPayload);
          }
          return;
        }

        if (op === "claim") {
          const claimId = String(message.id ?? "");
          const rev = (message.rev ?? 0) + 1;
          const regionPiles = roomPiles.get(currentRegion) ?? [];
          const index = regionPiles.findIndex(p => p.id === claimId);

          if (index === -1) {
            ws.send(JSON.stringify({ t: "refused", why: "loot already taken", text: "That loot has already been taken." }));
            return;
          }

          const pile = regionPiles[index];
          // Check exclusive claiming window
          const now = Date.now();
          if (pile.by && pile.by !== char.id) {
            const freeLeft = Math.max(0, (pile.free ?? 30000) - (now - (pile.at ?? now)));
            if (freeLeft > 0) {
              ws.send(JSON.stringify({
                t: "refused",
                why: "loot not yours",
                text: `That bag belongs to ${pile.byName} for another ${Math.ceil(freeLeft / 1000)} s.`
              }));
              return;
            }
          }

          regionPiles.splice(index, 1);
          roomPiles.set(currentRegion, regionPiles);
          saveMap("piles", roomPiles);

          const positiveItems = {};
          for (const [it, count] of Object.entries(pile.items ?? {})) {
            positiveItems[it] = Math.abs(count);
          }
          const settleId = "st_loot_claim_" + crypto.randomBytes(6).toString("hex");
          const sourceName = pile.by === "" ? "a fallen star" : (pile.byName || "unknown");
          ws.send(JSON.stringify({
            t: "settled",
            id: settleId,
            delta: { money: Math.abs(pile.money ?? 0), items: positiveItems },
            rev,
            why: "loot from " + sourceName,
          }));

          const pilesPayload = JSON.stringify({
            t: "piles",
            place: currentRegion,
            list: regionPiles,
          });
          for (const [, other] of room) {
            if (other.ws.readyState === WebSocket.OPEN) other.ws.send(pilesPayload);
          }
          return;
        }
      }

      if (type === "mark" || type === "marks") {
        const currentMarks = playerMarks.get(charId) ?? [];
        const markSet = new Set(currentMarks);
        let regMap = regionMarks.get(currentRegion);
        if (!regMap) {
          regMap = new Map();
          regionMarks.set(currentRegion, regMap);
        }

        const addTuples = [];
        const delFlags = [];

        if (type === "mark" && message.f) {
          const flag = String(message.f);
          const ms = Number(message.ms) || 0;
          if (message.off) {
            markSet.delete(flag);
            regMap.delete(flag);
            delFlags.push(flag);
          } else {
            markSet.add(flag);
            regMap.set(flag, { ms, expireAt: ms > 0 ? Date.now() + ms : 0 });
            addTuples.push([flag, ms]);
          }
        } else if (type === "marks" && Array.isArray(message.f)) {
          for (const item of message.f) {
            const flag = typeof item === "string" ? item : (Array.isArray(item) ? item[0] : item?.f);
            const ms = typeof item === "object" && !Array.isArray(item) ? (item?.ms || 0) : (Array.isArray(item) ? (item[1] || 0) : 0);
            if (flag) {
              markSet.add(flag);
              regMap.set(flag, { ms, expireAt: ms > 0 ? Date.now() + ms : 0 });
              addTuples.push([flag, ms]);
            }
          }
        }

        playerMarks.set(charId, [...markSet]);
        saveMap("marks", playerMarks);
        const marksPayload = JSON.stringify({
          t: "marks",
          add: addTuples,
          del: delFlags,
          by: id,
        });
        for (const [otherId, other] of room) {
          if (otherId !== id && other.ws.readyState === WebSocket.OPEN) other.ws.send(marksPayload);
        }
        return;
      }

      if (type === "door") {
        const doorPayload = JSON.stringify({ t: "door", id, k: message.k, x: message.x, z: message.z });
        for (const [otherId, other] of room) {
          if (otherId !== id && other.ws.readyState === WebSocket.OPEN) other.ws.send(doorPayload);
        }
        return;
      }

      if (type === "lift") {
        const liftPayload = JSON.stringify({ t: "lift", id, car: message.car, stop: message.stop, from: message.from, t0: Date.now() });
        for (const [otherId, other] of room) {
          if (otherId !== id && other.ws.readyState === WebSocket.OPEN) other.ws.send(liftPayload);
        }
        return;
      }

      if (type === "seat") {
        const seatPayload = JSON.stringify({ t: "seat", id, rider: id, driver: message.driver ?? null });
        for (const [otherId, other] of room) {
          if (otherId !== id && other.ws.readyState === WebSocket.OPEN) other.ws.send(seatPayload);
        }
        return;
      }

      if (type === "edit" || type === "art" || type === "turf") {
        const regionKey = message.region || currentRegion;
        const currentEdits = worldEdits.get(regionKey) ?? [];
        const nextEdits = [...currentEdits, { type, by: char.name, at: Date.now(), data: message }];
        worldEdits.set(regionKey, nextEdits);
        saveMap("world-edits", worldEdits);
        for (const [otherId, other] of room) {
          if (otherId !== id && other.ws.readyState === WebSocket.OPEN) {
            other.ws.send(JSON.stringify({ t: type, id, ...message, by: char.name, at: Date.now() }));
          }
        }
        return;
      }

      if (type === "friends") {
        if (Array.isArray(message.users)) {
          friends.set(charId, message.users);
          saveMap("friends", friends);
        }
        ws.send(JSON.stringify({ t: "friends", users: friends.get(charId) ?? [] }));
        return;
      }

      if (type === "heed") {
        for (const [otherId, other] of room) {
          if (otherId !== id && other.ws.readyState === WebSocket.OPEN) {
            other.ws.send(JSON.stringify({ t: "heed", id, n: message.n, on: 1 }));
          }
        }
        return;
      }
      if (type === "pvp" || type === "aggr") {
        for (const [otherId, other] of room) {
          if (otherId !== id && other.ws.readyState === WebSocket.OPEN) {
            other.ws.send(JSON.stringify({ t: type, id, from: id, ...message }));
          }
        }
        return;
      }
      if (type === "fc" || type === "ct" || type === "gym") {
        for (const [otherId, other] of room) {
          if (otherId !== id && other.ws.readyState === WebSocket.OPEN) {
            other.ws.send(JSON.stringify({ t: type, id, from: id, ...message }));
          }
        }
        return;
      }

      if (type === "call") {
        const callPayload = JSON.stringify({
          t: "call",
          by: id,
          national: message.national,
          x: message.x,
          z: message.z,
          ok: message.ok ?? true,
        });
        for (const [otherId, other] of room) {
          if (otherId !== id && other.ws.readyState === WebSocket.OPEN) {
            other.ws.send(callPayload);
          }
        }
        return;
      }

      if (type === "wev") {
        for (const [otherId, other] of room) {
          if (otherId !== id && other.ws.readyState === WebSocket.OPEN) {
            other.ws.send(JSON.stringify({ t: "wev", id, from: id, ...message }));
          }
        }
        return;
      }

      if (type === "roamers") {
        for (const [, other] of room) {
          if (other.ws.readyState === WebSocket.OPEN) {
            other.ws.send(JSON.stringify({ t: "roamers", gone: message.gone ?? [] }));
          }
        }
        return;
      }

      if (type === "herds") {
        for (const [, other] of room) {
          if (other.ws.readyState === WebSocket.OPEN) {
            other.ws.send(JSON.stringify({ t: "herds", list: message.list ?? [] }));
          }
        }
        return;
      }

      if (type === "baits") {
        for (const [, other] of room) {
          if (other.ws.readyState === WebSocket.OPEN) {
            other.ws.send(JSON.stringify({ t: "baits", list: message.list ?? [] }));
          }
        }
        return;
      }
      if (type === "duel" && message.op === "challenge") {
        const target = room.get(String(message.to));
        if (!target || target.ws.readyState !== WebSocket.OPEN) {
          ws.send(JSON.stringify({ t: "duel", op: "cancelled", why: "offline" }));
          return;
        }
        const challengeId = crypto.randomBytes(8).toString("hex");
        pendingDuels.set(challengeId, { from: id, to: String(message.to), at: Date.now(), rules: message.rules ?? {} });
        target.ws.send(JSON.stringify({ t: "duel", op: "challenged", id: challengeId, from: id, name: char.name, user: account.username, rules: message.rules ?? {} }));
        return;
      }
      if (type === "duel" && message.op === "answer") {
        const challengeId = String(message.id ?? "");
        const pending = pendingDuels.get(challengeId);
        if (!pending || pending.to !== id || Date.now() - pending.at > 60_000) {
          pendingDuels.delete(challengeId);
          ws.send(JSON.stringify({ t: "duel", op: "cancelled", why: "expired" }));
          return;
        }
        pendingDuels.delete(challengeId);
        const challenger = room.get(pending.from);
        if (challenger?.ws.readyState === WebSocket.OPEN) {
          challenger.ws.send(JSON.stringify({ t: "duel", op: "answer", id: challengeId, from: id, name: char.name, ok: message.ok === true, rules: pending.rules }));
        }
        if (message.ok === true && challenger?.ws.readyState === WebSocket.OPEN) {
          const duelId = challengeId;
          const activeDuel = {
            id: duelId,
            p1: { id: pending.from, ws: challenger.ws, char: challenger.char, ready: false, team: [] },
            p2: { id, ws, char, ready: false, team: [] },
            rules: pending.rules,
            at: Date.now(),
          };
          activeDuels.set(duelId, activeDuel);

          challenger.ws.send(JSON.stringify({
            t: "duel",
            op: "start",
            id: duelId,
            foe: id,
            name: char.name,
            rules: pending.rules,
            first: 1,
          }));
          ws.send(JSON.stringify({
            t: "duel",
            op: "start",
            id: duelId,
            foe: pending.from,
            name: challenger.char.name,
            rules: pending.rules,
            first: 0,
          }));
        }
        return;
      }
      if (type === "duel") {
        const duelId = String(message.id ?? "");
        const active = activeDuels.get(duelId) || findActiveDuel(id)?.duel;

        if (message.op === "ready" && active) {
          const me = active.p1.id === id ? active.p1 : active.p2;
          me.ready = true;
          me.team = Array.isArray(message.team) ? message.team : [];
          if (active.p1.ready && active.p2.ready) {
            const whistleMsg = JSON.stringify({ t: "duel", op: "whistle", id: active.id });
            if (active.p1.ws.readyState === WebSocket.OPEN) active.p1.ws.send(whistleMsg);
            if (active.p2.ws.readyState === WebSocket.OPEN) active.p2.ws.send(whistleMsg);
          }
          return;
        }

        if (message.op === "d" && active) {
          const foe = active.p1.id === id ? active.p2 : active.p1;
          if (foe.ws.readyState === WebSocket.OPEN) {
            foe.ws.send(JSON.stringify({ t: "duel", op: "d", id: active.id, p: message.p }));
          }
          return;
        }

        if (message.op === "hp" && active) {
          const foe = active.p1.id === id ? active.p2 : active.p1;
          if (foe.ws.readyState === WebSocket.OPEN) {
            foe.ws.send(JSON.stringify({ t: "duel", ...message, id: active.id }));
          }
          return;
        }

        if (message.op === "end" && active) {
          activeDuels.delete(active.id);
          const me = active.p1.id === id ? active.p1 : active.p2;
          const foe = active.p1.id === id ? active.p2 : active.p1;
          const iWon = message.why === "won";
          const winner = iWon ? me : foe;
          const loser = iWon ? foe : me;

          const battleRecord = {
            id: active.id,
            winner: winner.char.name,
            loser: loser.char.name,
            rules: active.rules,
            at: Date.now(),
          };
          battles.set(active.id, battleRecord);
          saveMap("battles", battles);

          if (winner.ws.readyState === WebSocket.OPEN) {
            winner.ws.send(JSON.stringify({ t: "duel", op: "over", id: active.id, result: "won" }));
          }
          if (loser.ws.readyState === WebSocket.OPEN) {
            loser.ws.send(JSON.stringify({ t: "duel", op: "over", id: active.id, result: "lost" }));
          }

          const wager = Number(active.rules?.wager || 0);
          if (wager > 0) {
            if (winner.ws.readyState === WebSocket.OPEN) {
              winner.ws.send(JSON.stringify({ t: "settled", id: active.id, why: "duel", delta: { money: wager }, rev: Date.now() }));
            }
            if (loser.ws.readyState === WebSocket.OPEN) {
              loser.ws.send(JSON.stringify({ t: "settled", id: active.id, why: "duel", delta: { money: -wager }, rev: Date.now() }));
            }
          }
          return;
        }

        if (message.op === "cancel") {
          const pending = [...pendingDuels.entries()].find(([, d]) => d.from === id || d.to === id);
          if (pending) {
            pendingDuels.delete(pending[0]);
            const otherId = pending[1].from === id ? pending[1].to : pending[1].from;
            const other = room.get(otherId);
            if (other?.ws.readyState === WebSocket.OPEN) {
              other.ws.send(JSON.stringify({ t: "duel", op: "cancelled", id: pending[0], why: "cancelled" }));
            }
          }
          if (active) {
            activeDuels.delete(active.id);
            const foe = active.p1.id === id ? active.p2 : active.p1;
            if (foe.ws.readyState === WebSocket.OPEN) {
              foe.ws.send(JSON.stringify({ t: "duel", op: "over", id: active.id, result: "won" }));
            }
          }
          return;
        }
      }
      if (type === "party") {
        if (message.op === "invite") {
          const targetId = String(message.to ?? "");
          const target = room.get(targetId) || [...room.values()].find(p => p.char?.id === targetId || p.char?.name === targetId);
          if (!target || target.ws.readyState !== WebSocket.OPEN) {
            ws.send(JSON.stringify({ t: "party", op: "answer", id: targetId, ok: false, name: "" }));
            return;
          }
          const inviteId = crypto.randomBytes(8).toString("hex");
          pendingPartyInvites.set(inviteId, { from: id, to: target.id, at: Date.now() });
          target.ws.send(JSON.stringify({ t: "party", op: "invite", id: inviteId, from: id, name: char.name, user: account.username }));
          return;
        }

        if (message.op === "answer") {
          const inviteId = String(message.id ?? "");
          const invite = pendingPartyInvites.get(inviteId);
          if (!invite || invite.to !== id || Date.now() - invite.at > 60_000) {
            pendingPartyInvites.delete(inviteId);
            return;
          }
          pendingPartyInvites.delete(inviteId);
          const leader = room.get(invite.from);
          const accepted = message.ok === true && leader?.ws.readyState === WebSocket.OPEN;
          if (leader?.ws.readyState === WebSocket.OPEN) {
            leader.ws.send(JSON.stringify({ t: "party", op: "answer", id, from: id, name: char.name, ok: accepted }));
          }
          if (accepted) {
            let pty = findActiveParty(invite.from);
            if (!pty) {
              const partyId = "pty_" + crypto.randomBytes(6).toString("hex");
              pty = {
                id: partyId,
                leader: invite.from,
                members: [
                  { id: invite.from, charId: leader.char.id, name: leader.char.name, user: leader.char.user, place: currentRegion, ws: leader.ws },
                  { id, charId: char.id, name: char.name, user: account.username, place: currentRegion, ws },
                ],
              };
              activeParties.set(partyId, pty);
            } else {
              if (!pty.members.some(m => m.id === id)) {
                pty.members.push({ id, charId: char.id, name: char.name, user: account.username, place: currentRegion, ws });
              }
            }
            broadcastPartyState(pty);
          }
          return;
        }

        if (message.op === "job") {
          const pty = findActiveParty(id);
          if (pty) {
            const jobMsg = JSON.stringify({ t: "party", op: "job", id: message.id, from: id });
            for (const m of pty.members) {
              if (m.id !== id && m.ws.readyState === WebSocket.OPEN) m.ws.send(jobMsg);
            }
          }
          return;
        }

        if (message.op === "tele") {
          const pty = findActiveParty(id);
          if (pty) {
            const teleMsg = JSON.stringify({ t: "party", op: "tele", ...message, from: id });
            for (const m of pty.members) {
              if (m.id !== id && m.ws.readyState === WebSocket.OPEN) m.ws.send(teleMsg);
            }
          }
          return;
        }

        if (message.op === "teleok") {
          const pty = findActiveParty(id);
          if (pty) {
            const target = pty.members.find(m => m.id === message.to);
            if (target && target.ws.readyState === WebSocket.OPEN) {
              target.ws.send(JSON.stringify({ t: "party", op: "teleok", from: id, ok: message.ok }));
            }
          }
          return;
        }

        if (message.op === "leave") {
          const pty = findActiveParty(id);
          if (pty) {
            pty.members = pty.members.filter(m => m.id !== id);
            ws.send(JSON.stringify({ t: "party", op: "state", leader: null, members: [] }));
            if (pty.members.length === 0) {
              activeParties.delete(pty.id);
            } else {
              if (pty.leader === id) pty.leader = pty.members[0].id;
              broadcastPartyState(pty);
            }
          }
          return;
        }

        if (message.op === "kick") {
          const pty = findActiveParty(id);
          if (pty && pty.leader === id) {
            const target = pty.members.find(m => m.id === message.who || m.user === message.user);
            if (target) {
              pty.members = pty.members.filter(m => m.id !== target.id);
              if (target.ws.readyState === WebSocket.OPEN) {
                target.ws.send(JSON.stringify({ t: "party", op: "state", leader: null, members: [] }));
              }
              broadcastPartyState(pty);
            }
          }
          return;
        }
      }
      if (type === "invite") {
        const targetId = String(message.to ?? "");
        const target = room.get(targetId);
        const kind = message.kind === "battle" ? "battle" : "trade";
        if (!target || target.ws.readyState !== WebSocket.OPEN) {
          ws.send(JSON.stringify({ t: "answer", id: targetId, name: "", kind, ok: false }));
          return;
        }
        const inviteKey = `${id}:${targetId}:${kind}`;
        pendingSocialInvites.set(inviteKey, { from: id, to: targetId, kind, at: Date.now() });
        target.ws.send(JSON.stringify({ t: "invite", id, name: char.name, kind }));
        return;
      }
      if (type === "answer") {
        const from = String(message.id ?? "");
        const prefix = `${from}:${id}:`;
        const entry = [...pendingSocialInvites.entries()].find(([key, invite]) => key.startsWith(prefix) && invite.to === id && Date.now() - invite.at < 60_000);
        if (!entry) return;
        const [inviteKey, invite] = entry;
        pendingSocialInvites.delete(inviteKey);
        const target = room.get(invite.from);
        const accepted = message.ok === true && target?.ws.readyState === WebSocket.OPEN;
        const answer = { t: "answer", id, name: char.name, kind: invite.kind, ok: accepted };
        target?.ws.send(JSON.stringify(answer));
        if (accepted) {
          target.ws.send(JSON.stringify({ t: "match", kind: invite.kind, with: id, name: char.name }));
          ws.send(JSON.stringify({ t: "match", kind: invite.kind, with: invite.from, name: target.char.name }));
          if (invite.kind === "trade") {
            const tradeId = "tr_" + crypto.randomBytes(6).toString("hex");
            activeTrades.set(tradeId, {
              id: tradeId,
              p1: { id: invite.from, charId: target.char.id, name: target.char.name, ws: target.ws, lot: {}, show: [], locked: false, confirmed: false, rev: null },
              p2: { id, charId: char.id, name: char.name, ws, lot: {}, show: [], locked: false, confirmed: false, rev: null },
            });
            target.ws.send(JSON.stringify({ t: "trade", op: "open", id: tradeId, name: char.name }));
            ws.send(JSON.stringify({ t: "trade", op: "open", id: tradeId, name: target.char.name }));
          }
        }
        return;
      }
      if (type === "trade") {
        const session = findActiveTrade(id);
        if (!session) {
          ws.send(JSON.stringify({ t: "trade", op: "closed", why: "left" }));
          return;
        }
        const { trade, me, other } = session;

        if (message.op === "offer") {
          me.lot = message.lot || {};
          me.show = message.show || [];
          trade.p1.locked = false;
          trade.p2.locked = false;
          trade.p1.confirmed = false;
          trade.p2.confirmed = false;

          if (other.ws.readyState === WebSocket.OPEN) {
            other.ws.send(JSON.stringify({
              t: "trade",
              op: "offer",
              side: "them",
              lot: me.lot,
              show: me.show,
            }));
          }
          const s = JSON.stringify({ t: "trade", op: "state", locked: [false, false], confirmed: [false, false] });
          ws.send(s);
          if (other.ws.readyState === WebSocket.OPEN) other.ws.send(s);
          return;
        }

        if (message.op === "lock" || message.op === "unlock") {
          me.locked = message.op === "lock";
          if (!me.locked) {
            trade.p1.confirmed = false;
            trade.p2.confirmed = false;
          }
          ws.send(JSON.stringify({
            t: "trade",
            op: "state",
            locked: [me.locked, other.locked],
            confirmed: [me.confirmed, other.confirmed],
          }));
          if (other.ws.readyState === WebSocket.OPEN) {
            other.ws.send(JSON.stringify({
              t: "trade",
              op: "state",
              locked: [other.locked, me.locked],
              confirmed: [other.confirmed, me.confirmed],
            }));
          }
          return;
        }

        if (message.op === "confirm") {
          if (me.locked && other.locked) {
            me.confirmed = true;
            me.rev = message.rev ?? 0;
            ws.send(JSON.stringify({
              t: "trade",
              op: "state",
              locked: [me.locked, other.locked],
              confirmed: [me.confirmed, other.confirmed],
            }));
            if (other.ws.readyState === WebSocket.OPEN) {
              other.ws.send(JSON.stringify({
                t: "trade",
                op: "state",
                locked: [other.locked, me.locked],
                confirmed: [other.confirmed, me.confirmed],
              }));
            }

            if (trade.p1.confirmed && trade.p2.confirmed) {
              const p1 = trade.p1;
              const p2 = trade.p2;
              activeTrades.delete(trade.id);

              const completedTrade = {
                id: trade.id,
                p1: { char: p1.charId, name: p1.name, lot: p1.lot },
                p2: { char: p2.charId, name: p2.name, lot: p2.lot },
                at: Date.now(),
              };
              trades.set(trade.id, completedTrade);
              saveMap("trades", trades);

              const p1Items = {};
              const p2Items = {};
              for (const [it, count] of Object.entries(p1.lot.items ?? {})) {
                p1Items[it] = (p1Items[it] || 0) - Number(count || 0);
                p2Items[it] = (p2Items[it] || 0) + Number(count || 0);
              }
              for (const [it, count] of Object.entries(p2.lot.items ?? {})) {
                p2Items[it] = (p2Items[it] || 0) - Number(count || 0);
                p1Items[it] = (p1Items[it] || 0) + Number(count || 0);
              }

              const delta1 = {
                money: Number(p2.lot.money || 0) - Number(p1.lot.money || 0),
                items: p1Items,
                take: p1.lot.mons ?? [],
                give: p2.show ?? [],
              };
              const delta2 = {
                money: Number(p1.lot.money || 0) - Number(p2.lot.money || 0),
                items: p2Items,
                take: p2.lot.mons ?? [],
                give: p1.show ?? [],
              };

              const closedDone = JSON.stringify({ t: "trade", op: "closed", why: "done" });
              p1.ws.send(closedDone);
              p2.ws.send(closedDone);

              p1.ws.send(JSON.stringify({
                t: "settled",
                id: trade.id,
                why: `trade with ${p2.name}`,
                delta: delta1,
                rev: (p1.rev || 0) + 1,
              }));
              p2.ws.send(JSON.stringify({
                t: "settled",
                id: trade.id,
                why: `trade with ${p1.name}`,
                delta: delta2,
                rev: (p2.rev || 0) + 1,
              }));
            }
          }
          return;
        }

        if (message.op === "cancel") {
          activeTrades.delete(trade.id);
          if (other.ws.readyState === WebSocket.OPEN) {
            other.ws.send(JSON.stringify({ t: "trade", op: "closed", why: "calledOff" }));
          }
          return;
        }
      }
      if (type === "sbase") {
        if (message.op === "list") {
          const baseList = [...sbases.values()].map(b => ({ ...b, mine: b.char === charId }));
          ws.send(JSON.stringify({ t: "sbase", op: "list", bases: baseList }));
          return;
        }
        if (message.op === "carve") {
          const base = {
            n: message.n,
            char: charId,
            name: char.name,
            user: account.username,
            theme: 0,
            tier: 1,
            decor: [],
          };
          sbases.set(String(message.n), base);
          saveMap("sbases", sbases);
          broadcastToRoom(currentRegion, { t: "sbase", op: "base", base: { ...base, mine: false } });
          ws.send(JSON.stringify({ t: "sbase", op: "base", base: { ...base, mine: true } }));
          ws.send(JSON.stringify({ t: "sbase", op: "mine", base: { ...base, mine: true } }));
          return;
        }
        if (message.op === "decor") {
          const base = [...sbases.values()].find(b => b.char === charId);
          if (base) {
            base.decor = message.layout || [];
            saveMap("sbases", sbases);
            broadcastToRoom(currentRegion, { t: "sbase", op: "base", base: { ...base, mine: false } });
          }
          return;
        }
        if (message.op === "close") {
          const base = [...sbases.values()].find(b => b.char === charId);
          if (base) {
            sbases.delete(String(base.n));
            saveMap("sbases", sbases);
            broadcastToRoom(currentRegion, { t: "sbase", op: "gone", n: base.n });
          }
          return;
        }
        for (const [otherId, other] of room) {
          if (otherId !== id && other.ws.readyState === WebSocket.OPEN) {
            other.ws.send(JSON.stringify({ t: "sbase", id, ...message }));
          }
        }
        return;
      }
      if (["quest", "npc", "errand", "care", "codename", "home", "work", "team-rocket-errand"].includes(type)) {
        const key = charId;
        if (type === "quest") {
          quests.set(key, Array.isArray(message.quests) ? message.quests : (quests.get(key) ?? []));
          saveMap("quests", quests);
        }
        if (["npc", "sbase", "errand", "care", "codename", "home", "work"].includes(type)) {
          npcState.set(key, { ...(npcState.get(key) ?? {}), [type]: message });
          saveMap("npc-state", npcState);
        }
      }
      if (["faction", "guild", "codename"].includes(type)) {
        guilds.set(charId, { guild: message.guild ?? message.faction ?? null, role: message.role ?? null, updatedAt: Date.now() });
        saveMap("guilds", guilds);
      }
      if (["lift", "ride", "fly", "mount", "seat", "aboard", "tele"].includes(type)) {
        mounts.set(charId, { riding: type === "lift" || type === "ride", flying: type === "fly" || message.fly === true, species: message.species ?? null, place: message.place ?? region, updatedAt: Date.now() });
        saveMap("mounts", mounts);
      }
      if (["party", "party-invite", "party-kick", "invite", "answer"].includes(type)) {
        const key = charId;
        parties.set(key, Array.isArray(message.members) ? message.members : (parties.get(key) ?? []));
        saveMap("parties", parties);
      }

      if (type === "pc" || type === "errand") {
        ws.send(JSON.stringify({
          t: type,
          ok: true,
          op: message.op,
          rev: Date.now(),
          ...(message.box !== undefined ? { box: message.box } : {}),
          ...(message.slot !== undefined ? { slot: message.slot } : {}),
        }));
        return;
      }

      if (type === "mart") {
        const op = message.op;
        const rev = message.rev ?? Date.now();
        if (op === "visit") {
          ws.send(JSON.stringify({
            t: "mart",
            ok: true,
            op: "seen",
            mart: message.mart ?? "",
            rev,
            ...(message.floor !== undefined ? { floor: message.floor } : {}),
            ...(message.slot !== undefined ? { slot: message.slot } : {}),
          }));
          return;
        }

        if (op === "buy") {
          const qty = Math.max(1, Number(message.n ?? message.count ?? 1));
          const itemInfo = itemSaleData[message.item];
          const unitPrice = itemInfo?.price ?? 100;
          const totalPrice = unitPrice * qty;
          const settleId = "st_mart_buy_" + crypto.randomBytes(6).toString("hex");
          ws.send(JSON.stringify({
            t: "settled",
            id: settleId,
            why: "bought " + (itemInfo?.name ?? message.item),
            delta: { money: -totalPrice, items: { [message.item]: qty } },
            rev,
            quiet: true,
          }));
          ws.send(JSON.stringify({
            t: "mart",
            ok: true,
            op: "bought",
            mart: message.mart ?? "",
            item: message.item,
            n: qty,
            count: qty,
            money: totalPrice,
            rev,
            gifts: Array.isArray(message.gifts) ? message.gifts : [],
            ...(message.stamp ? { stamp: message.stamp } : {}),
            ...(message.bonus ? { bonus: message.bonus } : {}),
          }));
          return;
        }

        if (op === "sell") {
          const qty = Math.max(1, Number(message.n ?? message.count ?? 1));
          const itemInfo = itemSaleData[message.item];
          const unitPrice = itemInfo?.price ? Math.floor(itemInfo.price / 2) : 50;
          const totalMoney = Number.isFinite(Number(message.money)) ? Number(message.money) : (unitPrice * qty);
          const settleId = "st_mart_sell_" + crypto.randomBytes(6).toString("hex");
          ws.send(JSON.stringify({
            t: "settled",
            id: settleId,
            why: "sold " + (itemInfo?.name ?? message.item),
            delta: { money: totalMoney, items: { [message.item]: -qty } },
            rev,
            quiet: true,
          }));
          ws.send(JSON.stringify({
            t: "mart",
            ok: true,
            op: "sold",
            mart: message.mart ?? "",
            item: message.item,
            n: qty,
            count: qty,
            money: totalMoney,
            rev,
          }));
          return;
        }

        if (op === "cart") {
          const rawLines = Array.isArray(message.lines) ? message.lines : [];
          let cartTotal = 0;
          const itemsAdded = {};
          const formattedLines = rawLines.map((line) => {
            let it, count;
            if (Array.isArray(line)) {
              it = String(line[0]);
              count = Number(line[1] ?? 1);
            } else if (line && typeof line === "object") {
              it = String(line.item);
              count = Number(line.n ?? 1);
            } else {
              it = String(line);
              count = 1;
            }
            count = Math.max(1, count);
            const unitPrice = itemSaleData[it]?.price ?? 100;
            cartTotal += unitPrice * count;
            itemsAdded[it] = (itemsAdded[it] ?? 0) + count;
            return [it, count];
          });
          const settleId = "st_mart_cart_" + crypto.randomBytes(6).toString("hex");
          ws.send(JSON.stringify({
            t: "settled",
            id: settleId,
            why: "cart purchase",
            delta: { money: -cartTotal, items: itemsAdded },
            rev,
            quiet: true,
          }));
          ws.send(JSON.stringify({
            t: "mart",
            ok: true,
            op: "paid",
            mart: message.mart ?? "",
            lines: formattedLines,
            rev,
            gifts: Array.isArray(message.gifts) ? message.gifts : [],
            stamp: message.stamp ?? null,
          }));
          return;
        }

        if (!["visit", "buy", "sell", "cart"].includes(op)) {
          console.warn(`[WS MART UNHANDLED OP] op='${op}' from ${char?.name || id}:`, JSON.stringify(message));
        }
        ws.send(JSON.stringify({
          t: "mart",
          ok: true,
          money: Number.isFinite(Number(message.money)) ? Number(message.money) : 0,
          rev,
          ...message,
        }));
        return;
      }

      if (type === "corner") {
        const op = message.op;
        const rev = message.rev ?? Date.now();
        if (op === "pack") {
          const k = Math.max(1, Number(message.k ?? 1));
          const coins = 50 * k;
          const cost = 1000 * k;
          const settleId = "st_gc_pack_" + crypto.randomBytes(6).toString("hex");
          ws.send(JSON.stringify({
            t: "settled",
            id: settleId,
            why: "coins from clerk",
            delta: { money: -cost, items: { coins } },
            rev,
            quiet: true,
          }));
          ws.send(JSON.stringify({
            t: "corner",
            ok: true,
            op: "packed",
            k,
            rev,
          }));
          return;
        }
        if (op === "prize") {
          const shelfKey = String(message.shelf || "celadon");
          const shelfData = gameCornerData?.shelves?.[shelfKey] || gameCornerData?.shelves?.celadon;
          const key = String(message.key || "f0");
          let prize = null;
          if (key.startsWith("f")) {
            const idx = parseInt(key.slice(1), 10);
            prize = shelfData?.fixed?.[idx];
          } else if (key.startsWith("r")) {
            const m = /^r(\d+)(?:\.(\d+))?$/.exec(key);
            if (m) {
              const rIdx = parseInt(m[1], 10);
              const iIdx = parseInt(m[2] ?? "0", 10);
              prize = shelfData?.rotating?.[rIdx]?.pool?.[iIdx];
            }
          }
          const coinsCost = prize?.coins ?? 500;
          const delta = { items: { coins: -coinsCost } };
          if (prize?.item) {
            delta.items[prize.item] = 1;
          } else if (prize?.national) {
            delta.give = [{
              national: prize.national,
              level: prize.level || 5,
              uid: "mon_" + crypto.randomBytes(4).toString("hex"),
            }];
          }
          const settleId = "st_gc_prize_" + crypto.randomBytes(6).toString("hex");
          ws.send(JSON.stringify({
            t: "settled",
            id: settleId,
            why: "prize traded",
            delta,
            rev,
            quiet: true,
          }));
          ws.send(JSON.stringify({
            t: "corner",
            ok: true,
            op: "prized",
            shelf: message.shelf,
            key: message.key,
            rev,
          }));
          return;
        }
        if (op === "spin") {
          const bet = Math.max(1, Number(message.bet || 1));
          const stops = [
            Math.floor(Math.random() * 20),
            Math.floor(Math.random() * 20),
            Math.floor(Math.random() * 20),
          ];
          const won = (stops[0] === stops[1] && stops[1] === stops[2]) ? (bet * 300) : 0;
          const netCoins = won - bet;
          if (netCoins !== 0) {
            const settleId = "st_gc_spin_" + crypto.randomBytes(6).toString("hex");
            ws.send(JSON.stringify({
              t: "settled",
              id: settleId,
              why: "slots",
              delta: { items: { coins: netCoins } },
              rev,
              quiet: true,
            }));
          }
          ws.send(JSON.stringify({
            t: "corner",
            ok: true,
            op: "spun",
            stops,
            won,
            rev,
          }));
          return;
        }
        if (op === "board") {
          const sums = Array.from({ length: 10 }, () => [5 + Math.floor(Math.random() * 4), 1]);
          ws.send(JSON.stringify({
            t: "corner",
            ok: true,
            op: "dealt",
            level: Number(message.level || 1),
            sums,
            rev,
          }));
          return;
        }
        if (op === "turn") {
          const i = Number(message.i ?? 0);
          const v = Math.random() < 0.2 ? 0 : (Math.random() < 0.6 ? 1 : 2);
          const over = v === 0 ? "boom" : "";
          ws.send(JSON.stringify({
            t: "corner",
            ok: true,
            op: "turned",
            i,
            v,
            coins: v > 0 ? (v * 2) : 0,
            level: 1,
            over,
            rev,
          }));
          return;
        }
        if (op === "quit") {
          const coinsWon = Number(message.coins ?? 0);
          if (coinsWon > 0) {
            const settleId = "st_gc_flip_" + crypto.randomBytes(6).toString("hex");
            ws.send(JSON.stringify({
              t: "settled",
              id: settleId,
              why: "voltorb flip",
              delta: { items: { coins: coinsWon } },
              rev,
              quiet: true,
            }));
          }
          ws.send(JSON.stringify({
            t: "corner",
            ok: true,
            op: "quitted",
            paid: coinsWon,
            rev,
          }));
          return;
        }
        if (!["pack", "prize", "spin", "board", "turn", "quit"].includes(op)) {
          console.warn(`[WS CORNER UNHANDLED OP] op='${op}' from ${char?.name || id}:`, JSON.stringify(message));
        }
        ws.send(JSON.stringify({ t: "corner", ok: true, ...message }));
        return;
      }

      if (type === "wild") {
        const sendWild = (payload, recipients = room) => {
          const packet = JSON.stringify(payload);
          for (const [targetId, target] of recipients) {
            if (target.ws.readyState === WebSocket.OPEN) target.ws.send(packet);
          }
        };

        if (message.op === "call") {
          const national = Number(message.national);
          const x = Number(message.x);
          const z = Number(message.z);
          if (room.wilds.size >= 128 || !Number.isInteger(national) || national < 1 || national > 65535 || !Number.isFinite(x) || !Number.isFinite(z)) {
            ws.send(JSON.stringify({ t: "wild", op: "lost", id: "", why: "invalid" }));
            return;
          }
          const wildId = "w_" + crypto.randomBytes(8).toString("hex");
          const wire = { id: wildId, national, x, z, facing: 0, anim: 0 };
          room.wilds.set(wildId, { wire, owner: id, updatedAt: Date.now() });
          sendWild({ t: "wd", add: [wire] });
          return;
        }

        if (message.op === "claim") {
          const wild = room.wilds.get(String(message.id ?? ""));
          if (!wild || (wild.wire.by && wild.wire.by !== id)) {
            ws.send(JSON.stringify({ t: "wild", op: "lost", id: message.id, why: "taken" }));
            return;
          }
          wild.wire = { ...wild.wire, by: id };
          wild.updatedAt = Date.now();
          sendWild({ t: "wd", add: [wild.wire] });
          ws.send(JSON.stringify({ t: "wild", op: "claimed", id: wild.wire.id, hp: wild.wire.hp ?? 1 }));
          for (const [otherId, other] of room) {
            if (otherId !== id && other.ws.readyState === WebSocket.OPEN) {
              other.ws.send(JSON.stringify({ t: "wild", op: "taken", id: wild.wire.id, why: "taken" }));
            }
          }
          return;
        }

        if (message.op === "pos") {
          const wild = room.wilds.get(String(message.id ?? ""));
          if (!wild || wild.wire.by !== id) return;
          for (const key of ["x", "z"]) {
            const value = Number(message[key]);
            if (Number.isFinite(value)) wild.wire[key] = value;
          }
          for (const [key, source] of [["air", "y"], ["sh", "sh"], ["lk", "lk"], ["hp", "hp"]]) {
            const value = Number(message[source]);
            if (Number.isFinite(value)) wild.wire[key] = value;
          }
          wild.updatedAt = Date.now();
          sendWild({
            t: "wd",
            s: [[wild.wire.id, wild.wire.x, wild.wire.z, wild.wire.facing ?? 0, wild.wire.anim ?? 0, id, wild.wire.air ?? 0, wild.wire.sh ?? 0, wild.wire.hp, wild.wire.lk ?? 0]],
          });
          return;
        }

        if (message.op === "end") {
          const wildId = String(message.id ?? "");
          const wild = room.wilds.get(wildId);
          if (!wild || (wild.wire.by ? wild.wire.by !== id : wild.owner !== id)) return;
          room.wilds.delete(wildId);
          sendWild({ t: "wilds", list: [...room.wilds.values()].map((entry) => entry.wire) });
          return;
        }
      }

      if (message.kind === "line" || ["hooked", "bite", "bob"].includes(type)) {
        const linePkt = JSON.stringify({ ...message, id, from: id, t: message.t || "line" });
        for (const [otherId, other] of room) {
          if (otherId !== id && other.ws.readyState === WebSocket.OPEN) {
            other.ws.send(linePkt);
          }
        }
        return;
      }

      if (type === "tw") {
        ws.send(JSON.stringify({ t: "tw", ok: true, ...message }));
        return;
      }

      if (type === "fa") {
        if (Array.isArray(message.c)) {
          let maxSeq = 0;
          for (const frame of message.c) {
            if (Array.isArray(frame) && typeof frame[0] === "number" && frame[0] > maxSeq) {
              maxSeq = frame[0];
            }
          }
          if (maxSeq > 0) {
            ws.send(JSON.stringify({ t: "y", a: maxSeq }));
          }
        }
        const targetChar = String(message.c || message.to || "");
        for (const [, other] of room) {
          if ((other.char?.id === targetChar || other.char?.name === targetChar) && other.ws.readyState === WebSocket.OPEN) {
            other.ws.send(JSON.stringify({ t: "fa", from: id, fromChar: charId, fromName: char.name, ...message }));
            break;
          }
        }
        return;
      }

      if (type === "info") {
        const player = room.get(id);
        if (player) {
          if (message.look) player.look = message.look;
          if (message.party) player.party = message.party;
        }
        for (const [otherId, other] of room) {
          if (otherId !== id && other.ws.readyState === WebSocket.OPEN) {
            other.ws.send(JSON.stringify({ t: "info", id, ...message }));
          }
        }
        return;
      }

      if (type === "wardrobe") {
        const charWardrobe = charWardrobes.get(charId) || { pieces: ["starter"], dyes: {}, current: {} };
        const op = message.op;
        if (op === "buy") {
          const item = String(message.item || message.piece || "cap");
          if (!charWardrobe.pieces.includes(item)) charWardrobe.pieces.push(item);
          charWardrobes.set(charId, charWardrobe);
          saveMap("char-wardrobes", charWardrobes);

          let price = 10000;
          if (item.startsWith("dye_")) {
            const col = item.replace("dye_", "");
            const dyeObj = wardrobeData?.dyes?.find((d) => d.colour === col);
            price = dyeObj?.price ?? 3500;
          } else {
            const pieceObj = wardrobeData?.pieces?.find((p) => p.item === item);
            if (pieceObj?.price) {
              price = pieceObj.price;
            } else if (item.startsWith("wear.hat.")) {
              const parts = item.split(".");
              const hatId = parseInt(parts[2], 10);
              const hatObj = wardrobeData?.hats?.find((h) => h.id === hatId);
              if (hatObj?.price) price = hatObj.price;
            }
          }

          const settleId = "st_wardrobe_" + crypto.randomBytes(6).toString("hex");
          ws.send(JSON.stringify({
            t: "settled",
            id: settleId,
            why: "bought " + item,
            delta: { money: -price, ...(item.startsWith("dye_") ? { items: { [item]: 1 } } : {}) },
            rev: Date.now(),
            quiet: true,
          }));
          ws.send(JSON.stringify({ t: "wardrobe", op: "bought", item, piece: item, ok: true }));
          return;
        }
        if (op === "dye") {
          const piece = String(message.piece || "cap");
          const colour = String(message.colour || message.item || "red");
          charWardrobe.dyes[piece] = colour;
          charWardrobes.set(charId, charWardrobe);
          saveMap("char-wardrobes", charWardrobes);
          ws.send(JSON.stringify({ t: "wardrobe", op: "dyed", item: colour, piece, ok: true }));
          return;
        }
        if (op === "mix") {
          const item = String(message.item || "redDye");
          ws.send(JSON.stringify({ t: "wardrobe", op: "mixed", item, ok: true }));
          return;
        }
        if (!["buy", "dye", "mix"].includes(op)) {
          console.warn(`[WS WARDROBE UNHANDLED OP] op='${op}' from ${char?.name || id}:`, JSON.stringify(message));
        }
        ws.send(JSON.stringify({ t: "wardrobe", ok: true, ...message }));
        return;
      }

      if (type === "home") {
        const op = message.op;
        if (op === "doors") {
          const doorsList = [];
          for (const [homeId, lease] of homeLeases) {
            doorsList.push([homeId, lease.name || lease.charName || "Trainer Home", lease.access || "open"]);
          }
          ws.send(JSON.stringify({ t: "home", op: "doors", list: doorsList }));
          return;
        }
        if (op === "market") {
          ws.send(JSON.stringify({
            t: "home",
            op: "market",
            rates: [["kanto", 1000], ["johto", 1000], ["hoenn", 1200], ["sinnoh", 1200]],
            cap: 3,
          }));
          return;
        }
        if (op === "mine") {
          const myLeases = [];
          for (const [homeId, lease] of homeLeases) {
            if (lease.charId === charId) {
              myLeases.push({ home: homeId, district: lease.district || "kanto", rent: lease.rent || 100 });
            }
          }
          ws.send(JSON.stringify({ t: "home", op: "mine", leases: myLeases }));
          return;
        }
        if (op === "layout") {
          const homeId = String(message.home);
          homeLayouts.set(homeId, message.layout || []);
          saveMap("home-layouts", homeLayouts);
          ws.send(JSON.stringify({ t: "home", op: "layout", home: homeId, layout: message.layout || [] }));
          return;
        }
        if (op === "stations") {
          const homeId = String(message.home);
          homeStations.set(homeId, message.s || {});
          saveMap("home-stations", homeStations);
          ws.send(JSON.stringify({ t: "home", op: "stations", home: homeId, s: message.s || {} }));
          return;
        }
        if (op === "lease" || op === "buy") {
          const homeId = String(message.home || `home_${crypto.randomBytes(3).toString("hex")}`);
          const district = message.district || "kanto";
          const rent = (district === "hoenn" || district === "sinnoh") ? 1200 : 1000;
          const lease = {
            home: homeId,
            charId,
            charName: char.name,
            user: account.username,
            district,
            access: "open",
            rent,
            at: Date.now(),
          };
          homeLeases.set(homeId, lease);
          saveMap("home-leases", homeLeases);
          const settleId = "st_home_" + crypto.randomBytes(6).toString("hex");
          ws.send(JSON.stringify({
            t: "settled",
            id: settleId,
            why: "home lease",
            delta: { money: -rent },
            rev: Date.now(),
            quiet: true,
          }));
          const myLeases = [...homeLeases.values()].filter(l => l.charId === charId);
          ws.send(JSON.stringify({ t: "home", op: "mine", leases: myLeases }));
          return;
        }
        if (op === "invite") {
          const targetChar = String(message.to || "");
          for (const [, other] of room) {
            if ((other.char?.id === targetChar || other.char?.name === targetChar) && other.ws.readyState === WebSocket.OPEN) {
              other.ws.send(JSON.stringify({ t: "home", op: "invited", home: message.home, name: char.name }));
              break;
            }
          }
          return;
        }
        if (!["doors", "market", "mine", "layout", "stations", "lease", "buy", "invite"].includes(op)) {
          console.warn(`[WS HOME UNHANDLED OP] op='${op}' from ${char?.name || id}:`, JSON.stringify(message));
        }
        ws.send(JSON.stringify({ t: "home", ok: true, ...message }));
        return;
      }

      if (type === "duty") {
        if (message.op === "answer") {
          ws.send(JSON.stringify({ t: "duty", op: "out", ok: true, id: message.id, why: "clear" }));
          return;
        }
        ws.send(JSON.stringify({ t: "duty", ok: true, ...message }));
        return;
      }

      if (type === "care") {
        if (message.op === "walk") {
          const charCare = daycareState.get(charId) || { steps: 0 };
          charCare.steps = (charCare.steps || 0) + (Number(message.n) || 1);
          daycareState.set(charId, charCare);
          saveMap("daycare-state", daycareState);
          ws.send(JSON.stringify({ t: "care", op: "walk", n: charCare.steps, ok: true }));
          return;
        }
        ws.send(JSON.stringify({ t: "care", ok: true, op: message.op || "answer", n: message.n ?? 0 }));
        return;
      }

      if (type === "table") {
        const roundId = message.round || Math.floor(Date.now() / 10000);
        if (message.op === "spin" || message.op === "bet") {
          const seed = Math.floor(Math.random() * 1000000);
          const landed = Math.floor(Math.random() * 37);
          const stake = Number(message.stake || 10);
          const settleId = "st_table_" + crypto.randomBytes(6).toString("hex");
          ws.send(JSON.stringify({
            t: "settled",
            id: settleId,
            why: "roulette",
            delta: { items: { coins: stake } },
            rev: Date.now(),
            quiet: true,
          }));
          const spunPkt = JSON.stringify({
            t: "table",
            op: "spun",
            round: roundId,
            seed,
            at: landed,
            wins: [{ name: char.name, me: true, net: stake * 2 }],
          });
          ws.send(spunPkt);
          for (const [otherId, other] of room) {
            if (otherId !== id && other.ws.readyState === WebSocket.OPEN) {
              other.ws.send(JSON.stringify({
                t: "table",
                op: "spun",
                round: roundId,
                seed,
                at: landed,
                wins: [{ name: char.name, me: false, net: stake * 2 }],
              }));
            }
          }
          return;
        }
        ws.send(JSON.stringify({
          t: "table",
          op: "state",
          round: roundId,
          closes: 0,
          seats: [[0, char.name]],
          last: [0, 15, 22],
          left: 0,
          sat: 0,
        }));
        return;
      }

      if (type === "tour") {
        if (message.op === "offer") {
          ws.send(JSON.stringify({
            t: "tour",
            op: "offer",
            seller: message.seller || "bus_1",
            stop: message.stop || 0,
            item: message.item || "ticket",
            price: 500,
            mine: false,
          }));
          return;
        }
        if (message.op === "buy" || message.op === "sold") {
          const settleId = "st_tour_" + crypto.randomBytes(6).toString("hex");
          ws.send(JSON.stringify({
            t: "settled",
            id: settleId,
            why: "bus ticket",
            delta: { money: -500 },
            rev: Date.now(),
            quiet: true,
          }));
          ws.send(JSON.stringify({ t: "tour", ok: true, op: "sold", seller: message.seller || "bus_1", me: true }));
          return;
        }
        if (!["offer", "buy", "sold"].includes(message.op)) {
          console.warn(`[WS TOUR UNHANDLED OP] op='${message.op}' from ${char?.name || id}:`, JSON.stringify(message));
        }
        ws.send(JSON.stringify({ t: "tour", ok: true, ...message }));
        return;
      }

      if (type === "dig") {
        const op = message.op;
        const siteId = message.id || message.k || "site_default";
        let regSites = regionDigSites.get(currentRegion);
        if (!regSites) {
          regSites = new Map();
          regionDigSites.set(currentRegion, regSites);
        }

        if (op === "start") {
          regSites.set(siteId, { backAt: 0, by: id });
          activeDigHits.set(siteId, { hits: 0, by: id });
          const sitePacket = JSON.stringify({
            t: "dig",
            op: "site",
            s: [siteId, 0, id],
            name: char?.name || "Player",
          });
          ws.send(sitePacket);
          for (const [otherId, other] of room) {
            if (otherId !== id && other.ws.readyState === WebSocket.OPEN) {
              other.ws.send(sitePacket);
            }
          }
          return;
        }

        if (op === "hit") {
          const state = activeDigHits.get(siteId) || { hits: 0, by: id };
          state.hits++;
          activeDigHits.set(siteId, state);
          const totalHits = 3;

          const hitPacket = JSON.stringify({
            t: "dig",
            op: "hit",
            id: siteId,
            n: state.hits,
            of: totalHits,
            by: id,
          });
          ws.send(hitPacket);
          for (const [otherId, other] of room) {
            if (otherId !== id && other.ws.readyState === WebSocket.OPEN) {
              other.ws.send(hitPacket);
            }
          }

          if (state.hits >= totalHits) {
            const loot = pickDigLoot(siteId);

            ws.send(JSON.stringify({
              t: "dig",
              op: "found",
              id: siteId,
              item: loot.item,
              n: loot.count,
            }));

            const settleId = "st_dig_" + crypto.randomBytes(6).toString("hex");
            ws.send(JSON.stringify({
              t: "settled",
              id: settleId,
              delta: { items: { [loot.item]: loot.count } },
              rev: Date.now(),
              why: loot.kind,
              quiet: true,
            }));

            const eco = economy.get(charId);
            if (eco && Array.isArray(eco.inventory)) {
              const existing = eco.inventory.find(i => (typeof i === "object" ? i.item === loot.item : i === loot.item));
              if (existing && typeof existing === "object") {
                existing.n = (existing.n || 1) + loot.count;
              } else {
                eco.inventory.push({ item: loot.item, n: loot.count });
              }
              saveMap("economy", economy);
            }

            const respawnMs = 300000;
            regSites.set(siteId, { backAt: Date.now() + respawnMs, by: null });
            activeDigHits.delete(siteId);

            const crumblePacket = JSON.stringify({
              t: "dig",
              op: "site",
              s: [siteId, respawnMs, null],
            });
            ws.send(crumblePacket);
            for (const [otherId, other] of room) {
              if (otherId !== id && other.ws.readyState === WebSocket.OPEN) {
                other.ws.send(crumblePacket);
              }
            }
          }
          return;
        }

        if (op === "stop") {
          regSites.delete(siteId);
          activeDigHits.delete(siteId);
          const stopPacket = JSON.stringify({
            t: "dig",
            op: "site",
            s: [siteId, 0, null],
          });
          ws.send(stopPacket);
          for (const [otherId, other] of room) {
            if (otherId !== id && other.ws.readyState === WebSocket.OPEN) {
              other.ws.send(stopPacket);
            }
          }
          return;
        }

        if (op === "smash") {
          const loot = pickDigLoot(siteId.startsWith("k") ? siteId : ("k" + siteId));
          ws.send(JSON.stringify({
            t: "dig",
            op: "found",
            id: siteId,
            item: loot.item,
            n: loot.count,
          }));
          const settleId = "st_smash_" + crypto.randomBytes(6).toString("hex");
          ws.send(JSON.stringify({
            t: "settled",
            id: settleId,
            delta: { items: { [loot.item]: loot.count } },
            rev: Date.now(),
            why: "smash",
            quiet: true,
          }));

          const eco = economy.get(charId);
          if (eco && Array.isArray(eco.inventory)) {
            const existing = eco.inventory.find(i => (typeof i === "object" ? i.item === loot.item : i === loot.item));
            if (existing && typeof existing === "object") {
              existing.n = (existing.n || 1) + loot.count;
            } else {
              eco.inventory.push({ item: loot.item, n: loot.count });
            }
            saveMap("economy", economy);
          }

          const respawnMs = 300000;
          regSites.set(siteId, { backAt: Date.now() + respawnMs, by: null });
          activeDigHits.delete(siteId);
          const crumblePacket = JSON.stringify({
            t: "dig",
            op: "site",
            s: [siteId, respawnMs, null],
          });
          ws.send(crumblePacket);
          for (const [otherId, other] of room) {
            if (otherId !== id && other.ws.readyState === WebSocket.OPEN) {
              other.ws.send(crumblePacket);
            }
          }
          return;
        }

        ws.send(JSON.stringify({ t: "dig", ok: true, id, ...message }));
        for (const [otherId, other] of room) {
          if (otherId !== id && other.ws.readyState === WebSocket.OPEN) {
            other.ws.send(JSON.stringify({ t: "dig", id, ...message }));
          }
        }
        return;
      }

      if (type === "fire") {
        ws.send(JSON.stringify({ t: "fire", ok: true, id, ...message }));
        for (const [otherId, other] of room) {
          if (otherId !== id && other.ws.readyState === WebSocket.OPEN) {
            other.ws.send(JSON.stringify({ t: "fire", id, ...message }));
          }
        }
        return;
      }

      if (type === "snack") {
        ws.send(JSON.stringify({ t: "snack", ok: true, id, ...message }));
        for (const [otherId, other] of room) {
          if (otherId !== id && other.ws.readyState === WebSocket.OPEN) {
            other.ws.send(JSON.stringify({ t: "snack", id, ...message }));
          }
        }
        return;
      }

      if (type === "cook") {
        if (message.op === "stir") {
          const stirPkt = JSON.stringify({
            t: "cook",
            op: "stir",
            round: message.round || 1,
            by: id,
            grade: message.grade !== undefined ? message.grade : 2,
          });
          ws.send(stirPkt);
          for (const [otherId, other] of room) {
            if (otherId !== id && other.ws.readyState === WebSocket.OPEN) {
              other.ws.send(stirPkt);
            }
          }
          return;
        }
        if (message.op === "done") {
          const donePkt = JSON.stringify({
            t: "cook",
            op: "done",
            round: message.round || 1,
            out: [[id, "gourmetSnack"]],
          });
          ws.send(donePkt);
          for (const [otherId, other] of room) {
            if (otherId !== id && other.ws.readyState === WebSocket.OPEN) {
              other.ws.send(donePkt);
            }
          }
          return;
        }
        ws.send(JSON.stringify({ t: "cook", ok: true, ...message }));
        return;
      }

      if (type === "faction") {
        const charFaction = charFactions.get(charId) || { faction: "league", standing: 100, codename: "" };
        if (message.faction) charFaction.faction = String(message.faction);
        if (message.standing !== undefined) charFaction.standing = Number(message.standing);
        charFactions.set(charId, charFaction);
        saveMap("char-factions", charFactions);
        ws.send(JSON.stringify({ t: "faction", op: "standing", faction: charFaction.faction, standing: charFaction.standing, ...message }));
        return;
      }

      if (type === "codename") {
        const code = String(message.code || message.name || "");
        const charFaction = charFactions.get(charId) || { faction: "league", standing: 100, codename: "" };
        charFaction.codename = code;
        charFactions.set(charId, charFaction);
        saveMap("char-factions", charFactions);
        ws.send(JSON.stringify({ t: "codename", ok: true, code }));
        return;
      }

      if (type === "mask") {
        if (message.op === "kits") {
          ws.send(JSON.stringify({ t: "mask", op: "kits", list: [], worn: null, at: 0 }));
          return;
        }
        if (message.op === "make") {
          const kit = {
            id: crypto.randomBytes(6).toString("hex"),
            alias: message.alias || "Agent",
            look: message.look || {},
            by: message.counter || "salon",
            burnt: false,
          };
          ws.send(JSON.stringify({ t: "mask", op: "made", kit }));
          return;
        }
        ws.send(JSON.stringify({ t: "mask", op: "change", ms: 0, worn: message.worn ?? null, ...message }));
        return;
      }

      if (type === "work") {
        ws.send(JSON.stringify({ t: "work", ok: true, op: message.op || "list", jobs: [], ...message }));
        return;
      }

      if (type === "snag") {
        ws.send(JSON.stringify({
          t: "snag",
          op: "result",
          ok: true,
          uid: message.victim || message.id || "mon_snagged",
          text: "Shadow Pokémon snagged!",
        }));
        return;
      }

      if (type === "bet") {
        ws.send(JSON.stringify({
          t: "bet",
          ok: true,
          on: message.on,
          side: message.side,
          stake: message.stake || 100,
          pays: (message.stake || 100) * 2,
        }));
        return;
      }

      if (type === "collector") {
        ws.send(JSON.stringify({ t: "collector", ok: true, ...message }));
        return;
      }

      if (type === "w") {
        ws.send(JSON.stringify({ t: "w", on: 1, ...message }));
        for (const [otherId, other] of room) {
          if (otherId !== id && other.ws.readyState === WebSocket.OPEN) {
            other.ws.send(JSON.stringify({ t: "w", on: 1, id, ...message }));
          }
        }
        return;
      }

      if (type === "hallwant") {
        ws.send(JSON.stringify({ t: "hallwant", ks: message.ks || [] }));
        return;
      }

      if (type === "nf") {
        ws.send(JSON.stringify({ t: "nf", ok: true, ...message }));
        return;
      }

      if (type === "peek") {
        const targetChar = String(message.id || "");
        const target = [...characters.values()].find(c => c.id === targetChar || c.name === targetChar);
        ws.send(JSON.stringify({ t: "peek", id: message.id, ok: true, char: target || null }));
        return;
      }

      if (type === "aboard") {
        ws.send(JSON.stringify({ t: "aboard", r: message.r ?? 0 }));
        return;
      }

      if (type === "road" || type === "exhibit") {
        for (const [otherId, other] of room) {
          if (otherId !== id && other.ws.readyState === WebSocket.OPEN) {
            other.ws.send(JSON.stringify({ ...message, id }));
          }
        }
        return;
      }

      if (type === "quest") {
        const charQuestState = charQuests.get(charId) || { list: [], qp: 0, unlocks: [], wornTitle: null };
        const op = message.op;
        if (op === "wear") {
          charQuestState.wornTitle = message.title || null;
          charQuests.set(charId, charQuestState);
          saveMap("char-quests", charQuests);
          ws.send(JSON.stringify({ t: "quest", op: "worn", title: charQuestState.wornTitle }));
          return;
        }
        if (op === "step") {
          const q = String(message.quest || "");
          const stage = String(message.stage || "step_1");
          let entry = charQuestState.list.find(x => x.quest === q);
          if (!entry) {
            entry = { quest: q, stage, done: [] };
            charQuestState.list.push(entry);
          }
          entry.stage = stage;
          if (message.part && !entry.done.includes(message.part)) entry.done.push(message.part);
          charQuestState.qp = (charQuestState.qp || 0) + 10;
          charQuests.set(charId, charQuestState);
          saveMap("char-quests", charQuests);
          ws.send(JSON.stringify({ t: "quest", op: "credit", quest: q, stage, unlocks: [] }));
          return;
        }
        if (op === "gather") {
          const gKey = `${message.quest || "epic"}_${message.stage || "1"}`;
          ws.send(JSON.stringify({ t: "quest", op: "gather", g: gKey, who: [char.name] }));
          for (const [, other] of room) {
            if (other.ws.readyState === WebSocket.OPEN) {
              other.ws.send(JSON.stringify({ t: "quest", op: "up", place: currentRegion, list: [gKey] }));
            }
          }
          return;
        }
        if (op === "state") {
          ws.send(JSON.stringify({
            t: "quest",
            op: "state",
            list: formatQuestList(charQuestState.list || []),
            qp: charQuestState.qp || 0,
            unlocks: formatQuestUnlocks(charQuestState.unlocks || []),
          }));
          return;
        }
        ws.send(JSON.stringify({ t: "quest", ok: true, ...message }));
        return;
      }

      if (type === "npc") {
        const targetNpc = String(message.id || message.npc || message.k || "").toLowerCase();
        const questKey = String(message.quest || "");
        const op = String(message.op || "");
        
        // Milestone Story Progression: Prof. Oak (visit-oak)
        if (targetNpc === "oak" || targetNpc === "desk:oak" || questKey === "visit-oak") {
          const charQuestState = charQuests.get(charId) || { list: [], qp: 0, unlocks: [], wornTitle: null };
          let entry = charQuestState.list.find(x => x.quest === "visit-oak");
          if (!entry) {
            entry = { quest: "visit-oak", stage: "done", done: ["dex", "starter-balls"] };
            charQuestState.list.push(entry);
          } else {
            entry.stage = "done";
          }
          if (!charQuestState.unlocks.includes("title.pokedex_bearer")) {
            charQuestState.unlocks.push("title.pokedex_bearer");
          }
          charQuestState.qp = (charQuestState.qp || 0) + 50;
          charQuests.set(charId, charQuestState);
          saveMap("char-quests", charQuests);

          char.hasDex = true;
          characters.set(charId, char);
          saveMap("characters", characters);

          const oakPages = [
            "Prof. Oak: Ah, welcome! You must be new to Pallet Town.",
            "Prof. Oak: Here is your Pokédex! It automatically records data on Pokémon you've seen or caught.",
            "Prof. Oak: Take these Pokéballs as well. Throw them at weakened wild Pokémon to catch them!",
            "Prof. Oak: A grand adventure awaits you. Head north along Route 1 toward Viridian City!"
          ];

          ws.send(JSON.stringify({
            t: "npc",
            ok: true,
            id: "oak",
            quest: "visit-oak",
            done: true,
            reward: { dex: true, balls: 5 },
            pages: oakPages,
          }));
          ws.send(JSON.stringify({
            t: "quest",
            op: "credit",
            quest: "visit-oak",
            stage: "done",
            unlocks: formatQuestUnlocks(["dex", "starter-balls", "title.pokedex_bearer"]),
          }));
          return;
        }

        // Milestone Story Progression: Prof. Elm (visit-elm)
        if (targetNpc === "elm" || targetNpc === "desk:elm" || questKey === "visit-elm") {
          const charQuestState = charQuests.get(charId) || { list: [], qp: 0, unlocks: [], wornTitle: null };
          let entry = charQuestState.list.find(x => x.quest === "visit-elm");
          if (!entry) {
            entry = { quest: "visit-elm", stage: "done", done: ["dex", "starter-balls"] };
            charQuestState.list.push(entry);
          } else {
            entry.stage = "done";
          }
          if (!charQuestState.unlocks.includes("title.egg_researcher")) {
            charQuestState.unlocks.push("title.egg_researcher");
          }
          charQuestState.qp = (charQuestState.qp || 0) + 50;
          charQuests.set(charId, charQuestState);
          saveMap("char-quests", charQuests);

          char.hasDex = true;
          characters.set(charId, char);
          saveMap("characters", characters);

          const elmPages = [
            "Prof. Elm: Hello there! Welcome to my laboratory in New Bark Town.",
            "Prof. Elm: I study Pokémon evolution and breeding. Here is your Pokédex to help my research!",
            "Prof. Elm: And here are some Pokéballs. Always treat your Pokémon with love and care!"
          ];

          ws.send(JSON.stringify({
            t: "npc",
            ok: true,
            id: "elm",
            quest: "visit-elm",
            done: true,
            reward: { dex: true, balls: 5 },
            pages: elmPages,
          }));
          ws.send(JSON.stringify({
            t: "quest",
            op: "credit",
            quest: "visit-elm",
            stage: "done",
            unlocks: formatQuestUnlocks(["dex", "starter-balls", "title.egg_researcher"]),
          }));
          return;
        }

        // Scripted NPC / Trainer Battle & Dialogue locking state machine
        if (op === "lock") {
          const npcKey = String(message.k || message.id || "");
          const isTalk = !!message.talk;
          const existing = activeNpcLocks.get(npcKey);

          if (existing && existing.id !== id && !isTalk && !existing.talk) {
            // NPC is already locked in battle by another player
            ws.send(JSON.stringify({
              t: "npc",
              op: "busy",
              k: npcKey,
              id: existing.id,
              name: existing.name,
            }));
            return;
          }

          // Lock acquired
          activeNpcLocks.set(npcKey, {
            charId,
            id,
            name: char?.name || charId,
            talk: isTalk,
            at: Date.now(),
            roomKey: roomKeyFor(currentRegion, channel, eventId),
          });

          // Reply 'ok' to the requester so dialogue or battle commences immediately!
          ws.send(JSON.stringify({
            t: "npc",
            op: "ok",
            k: npcKey,
          }));

          // Broadcast 'on' to other players in the room
          for (const [otherId, other] of room) {
            if (otherId !== id && other.ws.readyState === WebSocket.OPEN) {
              other.ws.send(JSON.stringify({
                t: "npc",
                op: "on",
                k: npcKey,
                id,
                name: char?.name || charId,
                talk: isTalk ? 1 : 0,
              }));
            }
          }
          return;
        }

        if (op === "free") {
          const npcKey = String(message.k || message.id || "");
          const existing = activeNpcLocks.get(npcKey);
          if (existing && existing.id === id) {
            activeNpcLocks.delete(npcKey);
          }
          const isTalk = !!message.talk;
          const result = String(message.r || "quit");

          // Broadcast 'off' to other players in the room
          for (const [otherId, other] of room) {
            if (otherId !== id && other.ws.readyState === WebSocket.OPEN) {
              other.ws.send(JSON.stringify({
                t: "npc",
                op: "off",
                k: npcKey,
                id,
                name: char?.name || charId,
                r: result,
                talk: isTalk ? 1 : 0,
              }));
            }
          }

          ws.send(JSON.stringify({
            t: "npc",
            op: "free",
            ok: true,
            k: npcKey,
          }));
          return;
        }

        if (op === "say") {
          const npcKey = String(message.k || message.id || "");
          for (const [otherId, other] of room) {
            if (otherId !== id && other.ws.readyState === WebSocket.OPEN) {
              other.ws.send(JSON.stringify({
                t: "npc",
                op: "say",
                k: npcKey,
                text: String(message.text || ""),
                id,
              }));
            }
          }
          return;
        }

        if (op === "feel") {
          const npcKey = String(message.k || message.id || "");
          for (const [otherId, other] of room) {
            if (otherId !== id && other.ws.readyState === WebSocket.OPEN) {
              other.ws.send(JSON.stringify({
                t: "npc",
                op: "feel",
                k: npcKey,
                e: message.e,
                id,
              }));
            }
          }
          return;
        }

        ws.send(JSON.stringify({ t: "npc", ok: true, ...message }));
        return;
      }

      if (type === "place") {
        const player = room.get(id);
        const newPlace = String(message.place || "");
        if (player) {
          player.place = newPlace;
          if (message.a) player.lastA = message.a;
        }
        const pty = findActiveParty(id);
        if (pty) {
          const mem = pty.members.find(m => m.id === id);
          if (mem) mem.place = newPlace;
          broadcastPartyState(pty);
        }
        for (const [otherId, other] of room) {
          if (otherId !== id && other.char && other.ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ t: "met", user: other.char.user, name: other.char.name, again: true }));
            other.ws.send(JSON.stringify({ t: "met", user: account.username, name: char.name, again: true }));
          }
        }
        for (const [otherId, other] of room) {
          if (otherId !== id && other.ws.readyState === WebSocket.OPEN) {
            other.ws.send(JSON.stringify({ t: "place", id, place: newPlace, a: message.a, site: message.site }));
          }
        }
        return;
      }

      if (type === "active") {
        const player = room.get(id);
        if (player) {
          player.active = message.on !== false;
        }
        return;
      }

      if (type === "claim") {
        const userLetters = letters.get(account.username) ?? letters.get(charId) ?? [];
        const unreadCount = userLetters.filter(l => !l.read).length;
        if (unreadCount > 0) {
          ws.send(JSON.stringify({ t: "mail", n: unreadCount, char: charId }));
          for (const letMsg of userLetters) {
            ws.send(JSON.stringify({ t: "letter", ...letMsg }));
          }
        }
        ws.send(JSON.stringify({ t: "settled", id: charId, why: "claim", delta: 0, rev: Number(message.rev) || 1, quiet: true }));
        return;
      }

      if (type === "pf") {
        const player = room.get(id);
        if (player) {
          player.perf = { h: message.h, lt: message.lt, at: Date.now() };
        }
        return;
      }

      if (type === "safety") {
        ws.send(JSON.stringify({ t: "safety", ok: true, rules: safetyRules.get(account.username) ?? {} }));
        return;
      }

      if (type === "fr") {
        ws.send(JSON.stringify({ t: "y", a: 1 }));
        return;
      }

      if (type === "reload") {
        ws.send(JSON.stringify({ t: "settled", id: charId, why: "reload", delta: 0, rev: 1, quiet: true }));
        return;
      }

      if (type === "boss") {
        const relay = JSON.stringify({ t: "boss", from: id, ...message });
        for (const [otherId, other] of room) {
          if (otherId !== id && other.ws.readyState === WebSocket.OPEN) {
            other.ws.send(relay);
          }
        }
        ws.send(JSON.stringify({ t: "boss", ok: true, ...message }));
        return;
      }

      if (type === "raid") {
        const relay = JSON.stringify({ t: "raid", from: id, ...message });
        for (const [otherId, other] of room) {
          if (otherId !== id && other.ws.readyState === WebSocket.OPEN) {
            other.ws.send(relay);
          }
        }
        ws.send(JSON.stringify({ t: "raid", ok: true, active: true, ...message }));
        return;
      }

      if (type === "staff") {
        if (!isStaff(account)) {
          ws.send(JSON.stringify({ t: "sys", text: "Staff permission required." }));
          return;
        }
        if (message.op === "reach" || message.op === "go") {
          const targetPlayer = [...room.values()].find(p => p.char?.id === message.target || p.char?.name === message.target);
          if (targetPlayer && targetPlayer.ws.readyState === WebSocket.OPEN) {
            targetPlayer.ws.send(JSON.stringify({ t: "staff", op: "go", by: char.name, place: message.place, a: message.a }));
          }
        }
        ws.send(JSON.stringify({ t: "staff", ok: true, ...message }));
        return;
      }

      const KNOWN_RELAY_TYPES = new Set(["p", "c", "an", "look", "face", "line", "hooked", "bite", "bob"]);
      if (!KNOWN_RELAY_TYPES.has(type)) {
        console.warn(`[WS UNHANDLED MSG] type='${type}' from ${char?.name || account.username || id}:`, JSON.stringify(message));
      }

      for (const [otherId, other] of room) {
        if (otherId !== id && other.ws.readyState === WebSocket.OPEN) {
          other.ws.send(JSON.stringify({ ...message, id }));
        }
      }
    }
  });

  ws.on("close", () => {
    const active = findActiveTrade(id);
    if (active) {
      activeTrades.delete(active.trade.id);
      if (active.other.ws.readyState === WebSocket.OPEN) {
        active.other.ws.send(JSON.stringify({ t: "trade", op: "closed", why: "left" }));
      }
    }
    const duelSession = findActiveDuel(id);
    if (duelSession) {
      activeDuels.delete(duelSession.duel.id);
      if (duelSession.foe.ws.readyState === WebSocket.OPEN) {
        duelSession.foe.ws.send(JSON.stringify({ t: "duel", op: "over", id: duelSession.duel.id, result: "won" }));
      }
    }
    const activePty = findActiveParty(id);
    if (activePty) {
      activePty.members = activePty.members.filter(m => m.id !== id);
      if (activePty.members.length === 0) {
        activeParties.delete(activePty.id);
      } else {
        if (activePty.leader === id) activePty.leader = activePty.members[0].id;
        broadcastPartyState(activePty);
      }
    }
    // Release any active NPC / trainer battle locks held by this connection
    for (const [npcKey, lock] of activeNpcLocks) {
      if (lock.id === id) {
        activeNpcLocks.delete(npcKey);
        for (const [otherId, other] of room) {
          if (otherId !== id && other.ws.readyState === WebSocket.OPEN) {
            other.ws.send(JSON.stringify({
              t: "npc",
              op: "off",
              k: npcKey,
              id,
              name: lock.name,
              r: "quit",
              talk: lock.talk ? 1 : 0,
            }));
          }
        }
      }
    }
    room.delete(id);
    for (const [, other] of room) {
      if (other.ws.readyState === WebSocket.OPEN) {
        other.ws.send(JSON.stringify({ t: "roster", del: [id], out: [id], o: [id] }));
        other.ws.send(JSON.stringify({ t: "f", o: [id] }));
      }
    }
  });
});

// Periodic cleanup, dynamic weather and maintenance timer (Phase 6+)
const weatherCycle = ["clear", "rain", "sun", "fog"];
let weatherCycleIdx = 0;
let weatherTick = 0;

const cleanupInterval = setInterval(() => {
  const now = Date.now();
  for (const [user, until] of mutedUsers) {
    if (now > until) mutedUsers.delete(user);
  }
  for (const [ip, attempts] of loginAttempts) {
    if (now > attempts.resetAt) loginAttempts.delete(ip);
  }
  for (const [ip, attempts] of accountCreationAttempts) {
    if (now > attempts.resetAt) accountCreationAttempts.delete(ip);
  }
  for (const [roomKey, r] of rooms) {
    if (r.size === 0) {
      rooms.delete(roomKey);
      continue;
    }
    let expiredWild = false;
    for (const [wildId, wild] of r.wilds) {
      if (now - wild.updatedAt > 600000) {
        r.wilds.delete(wildId);
        expiredWild = true;
      }
    }
    if (expiredWild) {
      const packet = JSON.stringify({ t: "wilds", list: [...r.wilds.values()].map((wild) => wild.wire) });
      for (const [, player] of r) {
        if (player.ws.readyState === WebSocket.OPEN) player.ws.send(packet);
      }
    }
  }
  for (const [npcKey, lock] of activeNpcLocks) {
    if (now - lock.at > 600000) activeNpcLocks.delete(npcKey);
  }

  // Dynamic Weather Engine rotation every 10 ticks (5 minutes)
  weatherTick++;
  if (weatherTick % 10 === 0) {
    weatherCycleIdx = (weatherCycleIdx + 1) % weatherCycle.length;
    const newSky = weatherCycle[weatherCycleIdx];
    const activeRegions = new Set([...rooms.values()].filter((room) => room.size > 0).map((room) => room.region));
    for (const region of activeRegions) setWeather(region, newSky);
  }
}, 30000);

function gracefulShutdown() {
  console.log("Shutting down pokem server cleanly...");
  clearInterval(cleanupInterval);
  for (const [, r] of rooms) {
    for (const [, p] of r) {
      try {
        p.ws.send(JSON.stringify({ t: "sys", text: "Server is restarting or shutting down." }));
        p.ws.close();
      } catch { }
    }
  }
  server.close(() => {
    console.log("Server closed cleanly.");
    process.exit(0);
  });
  setTimeout(() => process.exit(0), 2000).unref();
}

process.on("SIGINT", gracefulShutdown);
process.on("SIGTERM", gracefulShutdown);

server.listen(port, host, () => {
  console.log(`Local pokem-compatible server listening on ${secure ? "https" : "http"}://${host}:${port}`);
  warmWorldChunks().catch((error) => console.warn("World chunk warmup failed", error.message));
});
