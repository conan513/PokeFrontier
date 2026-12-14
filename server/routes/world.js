import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { promisify } from "node:util";
import { gunzip } from "node:zlib";
import { root, dataDir } from "../config.js";
import { rooms, users, saves, worldEdits, safetyRules, userBlocks, letters, worldEvents, stalls, reports, matchmakingQueue, sbases, plazaState, tales, boards, saveMap, sqlite, worldWarmStatus, characters, inflightAssets, friends, guilds, economy, activeParties, tourneys, charQuests, mailQueue } from "../state.js";
import { json, auth, calendarEvents, setWeather, isStaff, extractBadgeIds } from "../utils.js";
import { notifyPlayer, broadcastToRoom } from "../rooms.js";
import { canAccessLocalRomSource } from "../local-rom-access.js";
import { upstreamAsset } from "../assets.js";
import { getMaintenanceState } from "../maintenance-mode.js";
import { creditRankedOutcome } from "../ws/battle.js";

function findSocketForChar(charId) {
  for (const room of rooms.values()) {
    for (const player of room.values()) {
      if (player?.char?.id === charId && player.ws?.readyState === 1) {
        return player.ws;
      }
    }
  }
  return null;
}

const STALL_LIFETIME_MS = 12 * 60 * 60 * 1000;

function normalizeStallPlace(value) {
  const place = String(value ?? "").trim().replace(/^world-/, "world:");
  return /^world:[a-z0-9][a-z0-9-]*$/i.test(place) ? place : null;
}

function stallListFor(place) {
  return stalls.get(place) ?? stalls.get(place.replace(":", "-")) ?? [];
}

function stallOwnerChar(stall) {
  return String(stall?._ownerChar ?? stall?.ownerChar ?? stall?.char ?? "");
}

function publicStall(stall) {
  const ownerChar = stallOwnerChar(stall);
  const character = characters.get(ownerChar);
  const {
    char,
    _ownerChar,
    _keeperMon,
    _escrowed,
    till,
    expiresAt,
    createdAt,
    ...publicData
  } = stall;
  return {
    ...publicData,
    owner: stall.owner ?? character?.user ?? "",
    ownerName: stall.ownerName ?? character?.name ?? "Trainer",
    ownerChar,
    keeper: Array.isArray(stall.keeper)
      ? stall.keeper
      : [Number(stall.keeper?.national ?? 0), false],
  };
}

function persistStallState(nextSaves, nextStalls) {
  sqlite.db.transaction(() => {
    sqlite.set("saves", Object.fromEntries(nextSaves));
    sqlite.set("stalls", Object.fromEntries(nextStalls));
  })();
  saves.clear();
  for (const [key, value] of nextSaves) saves.set(key, value);
  stalls.clear();
  for (const [key, value] of nextStalls) stalls.set(key, value);
}

function mutableSaveBag(data) {
  if (data.bag && typeof data.bag === "object" && !Array.isArray(data.bag)) return data.bag;
  if (data.items && typeof data.items === "object" && !Array.isArray(data.items)) return data.items;
  data.bag = {};
  return data.bag;
}

function findSavedMon(data, uid) {
  if (!uid) return null;
  for (const field of ["party", "box"]) {
    const list = Array.isArray(data[field]) ? data[field] : [];
    const index = list.findIndex((mon) => mon && typeof mon === "object" && mon.uid === uid);
    if (index >= 0) return { field, list, index, mon: list[index] };
  }
  return null;
}

function removeSavedMon(data, uid) {
  const found = findSavedMon(data, uid);
  if (!found) return null;
  found.list.splice(found.index, 1);
  return found.mon;
}

function addSavedMon(data, mon) {
  if (!mon || typeof mon.uid !== "string" || findSavedMon(data, mon.uid)) return false;
  data.party = Array.isArray(data.party) ? data.party : [];
  data.box = Array.isArray(data.box) ? data.box : [];
  (data.party.length < 6 ? data.party : data.box).push(mon);
  return true;
}

function canCreditStallMoney(data, amount) {
  const balance = Number(data.progress?.money ?? 0);
  return Number.isSafeInteger(amount) && amount >= 0
    && Number.isSafeInteger(balance) && balance >= 0
    && Number.isSafeInteger(balance + amount);
}

function restoreStallStock(data, stall) {
  const delta = { items: {}, give: [] };
  if (stall._escrowed) {
    for (const lot of Array.isArray(stall.lots) ? stall.lots : []) {
      if (lot?.mon && addSavedMon(data, lot.mon)) {
        delta.give.push(lot.mon);
      } else if (typeof lot?.item === "string" && Number.isSafeInteger(lot.n) && lot.n > 0) {
        const bag = mutableSaveBag(data);
        bag[lot.item] = Number(bag[lot.item] ?? 0) + lot.n;
        delta.items[lot.item] = (delta.items[lot.item] ?? 0) + lot.n;
      }
    }
    if (stall._keeperMon && addSavedMon(data, stall._keeperMon)) {
      delta.give.push(stall._keeperMon);
    }
  }
  const till = Number(stall.till ?? 0);
  if (Number.isSafeInteger(till) && till > 0) {
    data.progress = data.progress && typeof data.progress === "object" ? data.progress : {};
    data.progress.money = Number(data.progress.money ?? 0) + till;
    delta.money = till;
  }
  if (Object.keys(delta.items).length === 0) delete delta.items;
  if (delta.give.length === 0) delete delta.give;
  return delta;
}

function expireStalls(place) {
  const current = stallListFor(place);
  const now = Date.now();
  const nextSaves = new Map(saves);
  const active = [];
  const notifications = [];
  let changed = false;

  for (const stall of current) {
    const openedAt = Number(stall.createdAt ?? stall.updatedAt ?? 0);
    const expiresAt = Number(stall.expiresAt ?? (openedAt ? openedAt + STALL_LIFETIME_MS : 0));
    const ownerChar = stallOwnerChar(stall);
    const saveKey = `${ownerChar}:MAIN`;
    const save = ownerChar && nextSaves.get(saveKey);
    if (!expiresAt || expiresAt > now || !save?.data || typeof save.data !== "object") {
      active.push(stall);
      continue;
    }

    const data = structuredClone(save.data);
    if (!canCreditStallMoney(data, Number(stall.till ?? 0))) {
      active.push(stall);
      continue;
    }
    const delta = restoreStallStock(data, stall);
    const rev = (save.rev ?? 0) + 1;
    nextSaves.set(saveKey, { ...save, data, rev, savedAt: now });
    notifications.push({
      char: ownerChar,
      message: {
        t: "settled",
        id: `stall_expired_${crypto.randomBytes(10).toString("hex")}`,
        why: "stall expired",
        delta,
        rev,
        quiet: true,
      },
    });
    changed = true;
  }

  if (changed) {
    const nextStalls = new Map(stalls);
    if (active.length > 0) nextStalls.set(place, active);
    else nextStalls.delete(place);
    nextStalls.delete(place.replace(":", "-"));
    persistStallState(nextSaves, nextStalls);
    broadcastToRoom(place, { t: "stalls", place, list: active.map(publicStall) });
    for (const { char, message } of notifications) notifyPlayer(char, message);
  }

  return active;
}

let cachedBuildInfo = null;
const WORLD_EDITS_UPSTREAM_URL = "https://api.pokem.onl/api/world/edits";
const WORLD_EDIT_CACHE_DIR = path.join(dataDir, "world-edits-upstream");
const WORLD_EDIT_CACHE_MANIFEST = path.join(WORLD_EDIT_CACHE_DIR, "manifest.json");
const WORLD_EDIT_STAMPS_TTL_MS = 60_000;
const WORLD_EDIT_RESPONSE_CACHE_MAX_BYTES = 64 * 1024 * 1024;
const gunzipAsync = promisify(gunzip);
const worldEditResponseCache = new Map();
let worldEditResponseCacheBytes = 0;
let cachedOfficialWorldEditStamps = null;
let cachedOfficialWorldEditStampsAt = 0;
let officialWorldEditStampsRequest = null;
let cachedWorldEditManifest = null;
let cachedWorldEditManifestSignature = null;

function isOfficialWorldEditRegion(region) {
  return /^world-[a-z0-9][a-z0-9-]*$/i.test(region);
}

function normalizeRegionEdits(raw) {
  if (Array.isArray(raw)) return { at: 0, rows: [] };
  if (raw && typeof raw === "object") {
    return { at: Number(raw.at) || 0, rows: Array.isArray(raw.rows) ? raw.rows : [] };
  }
  return { at: 0, rows: [] };
}

function getWorldEditCacheManifest() {
  try {
    const stat = fs.statSync(WORLD_EDIT_CACHE_MANIFEST);
    const signature = `${stat.ino}:${stat.mtimeMs}:${stat.size}`;
    if (cachedWorldEditManifest && cachedWorldEditManifestSignature === signature) {
      return cachedWorldEditManifest;
    }
    const manifest = JSON.parse(fs.readFileSync(WORLD_EDIT_CACHE_MANIFEST, "utf8"));
    if (manifest?.version !== 1
      || !manifest.stamps || typeof manifest.stamps !== "object" || Array.isArray(manifest.stamps)
      || !manifest.regions || typeof manifest.regions !== "object" || Array.isArray(manifest.regions)) {
      throw new Error("world-edit cache manifest has an invalid shape");
    }
    cachedWorldEditManifest = manifest;
    cachedWorldEditManifestSignature = signature;
    return manifest;
  } catch (error) {
    if (error.code === "ENOENT") return null;
    throw error;
  }
}

function cachedWorldEditStamps() {
  const manifest = getWorldEditCacheManifest();
  if (!manifest) return null;
  const stamps = new Map();
  for (const [region, value] of Object.entries(manifest.stamps)) {
    const stamp = Number(value);
    if (isOfficialWorldEditRegion(region) && Number.isSafeInteger(stamp) && stamp >= 0) {
      stamps.set(region, stamp);
    }
  }
  return stamps;
}

async function loadCachedOfficialWorldEdits(region, stamp) {
  const manifest = getWorldEditCacheManifest();
  const manifestStamp = Number(manifest?.stamps[region]);
  if (!manifest || !Number.isSafeInteger(manifestStamp) || manifestStamp < stamp) return null;
  const record = manifest.regions[region];
  const recordStamp = Number(record?.stamp);
  if (!record || !Number.isSafeInteger(recordStamp) || recordStamp < stamp || typeof record.sha256 !== "string") {
    return null;
  }

  const legacyFileName = `${region}.${recordStamp}.${record.sha256}.json.gz`;
  if (!/^[a-f0-9]{64}$/i.test(record.sha256)
    || (record.file !== `${region}.json.gz` && record.file !== legacyFileName)) {
    throw new Error(`cached world edits manifest has an invalid file for ${region}`);
  }
  const file = path.join(WORLD_EDIT_CACHE_DIR, record.file);
  const compressed = await fs.promises.readFile(file);
  if (crypto.createHash("sha256").update(compressed).digest("hex") !== record.sha256) {
    throw new Error(`cached world edits checksum mismatch for ${region}`);
  }
  const decoded = await gunzipAsync(compressed);
  const payload = JSON.parse(decoded.toString("utf8"));
  if (!Array.isArray(payload?.rows) || !Number.isSafeInteger(Number(payload.at))) {
    throw new Error(`cached world edits have an invalid shape for ${region}`);
  }
  return payload;
}

async function getOfficialWorldEditStamps() {
  if (cachedOfficialWorldEditStamps
    && Date.now() - cachedOfficialWorldEditStampsAt < WORLD_EDIT_STAMPS_TTL_MS) {
    return cachedOfficialWorldEditStamps;
  }
  if (officialWorldEditStampsRequest) return officialWorldEditStampsRequest;

  officialWorldEditStampsRequest = (async () => {
    const response = await fetch(`${WORLD_EDITS_UPSTREAM_URL}?stamps`, {
      headers: { accept: "application/json", "user-agent": "Mozilla/5.0" },
      signal: AbortSignal.timeout(30_000),
    });
    if (!response.ok) throw new Error(`official stamps returned HTTP ${response.status}`);
    const payload = await response.json();
    if (!payload?.stamps || typeof payload.stamps !== "object" || Array.isArray(payload.stamps)) {
      throw new Error("official stamps response has an invalid shape");
    }

    const stamps = new Map();
    for (const [region, value] of Object.entries(payload.stamps)) {
      const stamp = Number(value);
      if (isOfficialWorldEditRegion(region) && Number.isSafeInteger(stamp) && stamp >= 0) {
        stamps.set(region, stamp);
      }
    }
    cachedOfficialWorldEditStamps = stamps;
    cachedOfficialWorldEditStampsAt = Date.now();
    return stamps;
  })().catch((error) => {
    try {
      const localStamps = cachedWorldEditStamps();
      if (localStamps?.size) {
        cachedOfficialWorldEditStamps = localStamps;
        cachedOfficialWorldEditStampsAt = Date.now();
        console.warn(`[WORLD EDITS] using downloaded stamps: ${error.message}`);
        return localStamps;
      }
    } catch (cacheError) {
      console.error(`[WORLD EDITS] downloaded stamp cache is invalid: ${cacheError.message}`);
    }
    if (cachedOfficialWorldEditStamps) {
      console.warn(`[WORLD EDITS] using stale official stamps: ${error.message}`);
      return cachedOfficialWorldEditStamps;
    }
    throw error;
  }).finally(() => {
    officialWorldEditStampsRequest = null;
  });
  return officialWorldEditStampsRequest;
}

function getCachedWorldEditResponse(key) {
  const cached = worldEditResponseCache.get(key);
  if (!cached) return null;
  worldEditResponseCache.delete(key);
  worldEditResponseCache.set(key, cached);
  return cached;
}

function cacheWorldEditResponse(key, region, body) {
  const size = Buffer.byteLength(body);
  if (size > WORLD_EDIT_RESPONSE_CACHE_MAX_BYTES) return;
  const previous = worldEditResponseCache.get(key);
  if (previous) {
    worldEditResponseCache.delete(key);
    worldEditResponseCacheBytes -= previous.size;
  }
  while (worldEditResponseCacheBytes + size > WORLD_EDIT_RESPONSE_CACHE_MAX_BYTES) {
    const [oldestKey, oldest] = worldEditResponseCache.entries().next().value ?? [];
    if (!oldestKey) break;
    worldEditResponseCache.delete(oldestKey);
    worldEditResponseCacheBytes -= oldest.size;
  }
  worldEditResponseCache.set(key, { region, body, size });
  worldEditResponseCacheBytes += size;
}

function invalidateWorldEditResponseCache(region) {
  for (const [key, cached] of worldEditResponseCache) {
    if (cached.region !== region) continue;
    worldEditResponseCache.delete(key);
    worldEditResponseCacheBytes -= cached.size;
  }
}

function worldEditLayerSet(value) {
  const layers = String(value ?? "").trim();
  return layers
    ? new Set((layers.includes(",") ? layers.split(",") : [...layers]).map((part) => part.trim()).filter(Boolean))
    : null;
}

function worldEditRowKey(row) {
  return `${row[0]}|${row[1]}`;
}

function uniqueProgressCount(value) {
  const entries = Array.isArray(value)
    ? value.map((entry) => entry && typeof entry === "object" ? entry.national ?? entry.id : entry)
    : value && typeof value === "object"
      ? Object.keys(value)
      : [];
  return new Set(entries
    .filter((entry) => (typeof entry === "number" || (typeof entry === "string" && /^\d+$/.test(entry)))
      && Number.isSafeInteger(Number(entry))
      && Number(entry) > 0)
    .map(Number)).size;
}

function leaderboardRows(entries) {
  return entries
    .filter((entry) => entry && typeof entry.name === "string" && entry.name && Number.isFinite(entry.value))
    .sort((a, b) => b.value - a.value || a.name.localeCompare(b.name))
    .slice(0, 25)
    .map(({ name, value, note }) => ({
      name: name.slice(0, 100),
      value,
      ...(typeof note === "string" ? { note: note.slice(0, 120) } : {}),
    }));
}

function localLeaderboards() {
  const trainers = [];
  const dexCaught = [];
  const dexSeen = [];
  const rankedByFormat = new Map();
  const towerById = new Map();
  const factionById = new Map();
  const guildMembers = new Map();
  const titleCounts = [];

  for (const [charId, char] of characters) {
    if (!char || typeof char.name !== "string" || !char.name) continue;
    const save = saves.get(`${charId}:MAIN`) ?? saves.get(charId);
    const data = save?.data && typeof save.data === "object" ? save.data : {};
    const progress = data.progress && typeof data.progress === "object" ? data.progress : {};
    const caught = uniqueProgressCount(progress.caught);
    const seen = uniqueProgressCount(progress.seen);
    if (caught > 0) dexCaught.push({ name: char.name, value: caught });
    if (seen > 0) dexSeen.push({ name: char.name, value: seen });

    const level = data.trainerLevel;
    if (Number.isSafeInteger(level) && level > 0) trainers.push({ name: char.name, value: level });

    const unlocks = charQuests.get(charId)?.unlocks;
    const unlockedTitles = Array.isArray(unlocks)
      ? new Set(unlocks.filter((unlock) => typeof unlock === "string" && unlock.startsWith("title."))).size
      : 0;
    if (unlockedTitles > 0) titleCounts.push({ name: char.name, value: unlockedTitles });

    const ratings = char.ratings && typeof char.ratings === "object" ? char.ratings : {};
    for (const [format, result] of Object.entries(ratings)) {
      if (!result || typeof result !== "object") continue;
      const { elo, wins, losses } = result;
      if (typeof elo !== "number"
        || !Number.isFinite(elo)
        || typeof wins !== "number"
        || !Number.isSafeInteger(wins)
        || typeof losses !== "number"
        || !Number.isSafeInteger(losses)
        || wins < 0
        || losses < 0
        || wins + losses === 0) continue;
      const rows = rankedByFormat.get(format) ?? [];
      rows.push({ name: char.name, value: elo, note: `${wins + losses} games` });
      rankedByFormat.set(format, rows);
    }

    const towerBest = progress.tower?.best;
    if (towerBest && typeof towerBest === "object" && !Array.isArray(towerBest)) {
      for (const [towerId, bestValue] of Object.entries(towerBest)) {
        const value = bestValue;
        if (!Number.isSafeInteger(value) || value <= 0) continue;
        const rows = towerById.get(towerId) ?? [];
        rows.push({ name: char.name, value });
        towerById.set(towerId, rows);
      }
    }

    const factionScores = progress.factions;
    if (factionScores && typeof factionScores === "object" && !Array.isArray(factionScores)) {
      for (const [factionId, score] of Object.entries(factionScores)) {
        if (!/^[a-z]{2,16}$/.test(factionId) || typeof score !== "number" || !Number.isFinite(score)) continue;
        const value = score;
        const rows = factionById.get(factionId) ?? [];
        rows.push({ name: char.name, value: Math.floor(value) });
        factionById.set(factionId, rows);
      }
    }

    const guild = guilds.get(charId)?.guild;
    const guildName = typeof guild === "string" ? guild : guild?.name;
    if (typeof guildName === "string" && guildName.trim()) {
      const members = guildMembers.get(guildName.trim()) ?? [];
      members.push(char.name);
      guildMembers.set(guildName.trim(), members);
    }
  }

  const formatLabel = (format) => ({
    standard: "Open Level 50",
    doubles: "Doubles",
    tower: "Tower",
    frontier: "Frontier",
  }[format] ?? format.replace(/[-_]/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase()));
  const knownFormats = new Set(["standard", ...rankedByFormat.keys()]);
  const rankedBoards = [...knownFormats].map((format) => ({
    id: format,
    name: formatLabel(format),
    unit: "rating",
    rows: leaderboardRows(rankedByFormat.get(format) ?? []),
  }));
  const towerIds = new Set(["battle-tower", ...towerById.keys()]);
  const towerBoards = [...towerIds].map((towerId) => ({
    id: towerId,
    name: towerId.replace(/[-_]/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase()),
    unit: "streak",
    rows: leaderboardRows(towerById.get(towerId) ?? []),
  }));
  const factionIds = factionById.size ? [...factionById.keys()] : ["faction"];
  const factionBoards = factionIds.map((factionId) => ({
    id: factionId,
    name: factionId === "faction" ? "Faction standing" : factionId.replace(/[-_]/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase()),
    unit: "pts",
    rows: leaderboardRows(factionById.get(factionId) ?? []),
  }));
  const guildRows = [...guildMembers.entries()].map(([name, members]) => ({
    name,
    value: members.length,
    note: `${members.length} members`,
  }));

  return {
    at: Date.now(),
    groups: [
      {
        id: "dex", name: "Pokédex", boards: [
          { id: "caught", name: "Species caught", unit: "species", rows: leaderboardRows(dexCaught) },
          { id: "seen", name: "Species seen", unit: "species", rows: leaderboardRows(dexSeen) },
        ]
      },
      { id: "ranked", name: "Ranked", boards: rankedBoards },
      { id: "tower", name: "Tower", boards: towerBoards },
      { id: "factions", name: "Factions", boards: factionBoards },
      {
        id: "trainers", name: "Trainers", boards: [
          { id: "level", name: "Trainer level", unit: "Lv", rows: leaderboardRows(trainers) },
          { id: "titles", name: "Titles owned", unit: "titles", rows: leaderboardRows(titleCounts) },
        ]
      },
      {
        id: "guilds", name: "Guilds", boards: [
          { id: "members", name: "Members", unit: "members", rows: leaderboardRows(guildRows) },
        ]
      },
    ],
  };
}

export function getClientBuildInfo() {
  const manifestFile = path.join(root, "mods", "_generated", "build-manifest.json");
  const serverUrlFile = path.join(root, "assets", "server-url.js");
  try {
    const manifestStat = fs.existsSync(manifestFile) ? fs.statSync(manifestFile) : null;
    const urlStat = fs.existsSync(serverUrlFile) ? fs.statSync(serverUrlFile) : null;
    const key = `${manifestStat ? `${manifestStat.mtimeMs}:${manifestStat.size}` : "0"}|${urlStat ? `${urlStat.mtimeMs}:${urlStat.size}` : "0"}`;
    if (cachedBuildInfo?.key === key) return cachedBuildInfo;

    if (manifestStat) {
      const manifest = JSON.parse(fs.readFileSync(manifestFile, "utf8"));
      if (manifest?.version && manifest?.client) {
        cachedBuildInfo = {
          key,
          version: String(manifest.version),
          client: String(manifest.client),
        };
        return cachedBuildInfo;
      }
    }

    const text = fs.readFileSync(serverUrlFile, "utf8");
    const verMatch = text.match(/\b[A-Za-z_$][\w$]*\s*=\s*[`'"](v\d+[^`'"]*)[`'"]/);
    const clientMatch = text.match(/\b[A-Za-z_$][\w$]*\s*=\s*[`'"]([a-f0-9]{8,})[`'"]/);
    cachedBuildInfo = {
      key,
      version: verMatch?.[1] ?? "v2026.11.25.17",
      client: clientMatch?.[1] ?? "4c62feff8e8c",
    };
    return cachedBuildInfo;
  } catch {
    return { version: "v2026.11.25.17", client: "4c62feff8e8c" };
  }
}

  export async function handleWorldRoutes(req, res, url, body) {
    if (url.pathname === "/api/stats" && req.method === "GET") {
      let playing = 0;
      const regionCounts = new Map();
      for (const [key, room] of rooms.entries()) {
        const roomPlayers = [...room.values()].filter((player) => player.joined && player.ws?.readyState === 1).length;
        playing += roomPlayers;
        if (roomPlayers > 0) {
          const reg = String(room.region || key.split(":")[0] || "elsewhere").replace(/^world:/, "");
          regionCounts.set(reg, (regionCounts.get(reg) ?? 0) + roomPlayers);
        }
      }
      const formatName = (s) => s.split(/[-_]/).filter(Boolean).map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ") || "Elsewhere";
      const regions = [...regionCounts.entries()].map(([region, players]) => {
        const label = formatName(region);
        return { region, label, land: label, players };
      });
      const now = Date.now();
      const build = getClientBuildInfo();
      const maintenanceState = getMaintenanceState(root);
      let stallCount = 0;
      for (const list of stalls.values()) {
        if (Array.isArray(list)) stallCount += list.length;
      }
      json(res, 200, {
        status: maintenanceState.active ? "maintenance" : "on",
        full: false,
        closed: maintenanceState.active,
        maintenance: maintenanceState.active ? maintenanceState : null,
        playing,
        peak: playing,
        trainers: characters.size,
        accounts: users.size,
        pokemon: saves.size,
        stalls: stallCount,
        version: build.version,
        client: build.client,
        protocol: 1,
        at: now,
        regions,
        servers: { [String(process.env.SERVER_ID ?? "local").slice(0, 40)]: playing, am: playing, eu: playing },
        services: [
          { key: "server", label: "Game server", state: maintenanceState.active ? "maintenance" : "up", at: now },
          { key: "world", label: "Live world", state: maintenanceState.active ? "maintenance" : "up", at: now },
          { key: "realtime", label: "Channels and live play", state: maintenanceState.active ? "maintenance" : "up", at: now },
          { key: "database", label: "Cloud saves", state: "up", at: now },
          { key: "signin", label: "Sign-in and accounts", state: "up", at: now },
        ],
        stream: null,
      });
      return;
    }
    if (url.pathname === "/api/events" && req.method === "GET") {
      const now = Date.now();
      const upstreamFile = path.join(root, "data", "upstream-events.json");
      let upstream = null;
      try {
        if (fs.existsSync(upstreamFile)) {
          upstream = JSON.parse(fs.readFileSync(upstreamFile, "utf8"));
        }
      } catch { }
      const localEvents = calendarEvents(now);
      const upstreamEvents = Array.isArray(upstream?.events)
        ? upstream.events.filter((e) => e && (!Number.isFinite(e.ends) || e.ends > now))
        : [];
      const seenIds = new Set(upstreamEvents.map((e) => e.id));
      const mergedEvents = [
        ...upstreamEvents,
        ...localEvents.filter((e) => !seenIds.has(e.id)),
      ];
      json(res, 200, {
        economy: upstream?.economy && typeof upstream.economy === "object" ? upstream.economy : {},
        wares: Array.isArray(upstream?.wares) ? upstream.wares : [],
        drives: Array.isArray(upstream?.drives) ? upstream.drives : [],
        events: mergedEvents,
      });
      return;
    }

    if (url.pathname === "/api/leaders" && req.method === "GET") {
      json(res, 200, localLeaderboards());
      return;
    }

    if (url.pathname === "/api/parties" && req.method === "GET") {
      const validKinds = new Set(["any", "quest", "raid", "hunt", "battle", "trade", "explore"]);
      const parties = [...activeParties.values()]
        .filter((party) => party.ad && party.members.length)
        .map((party) => {
          const leaderMember = party.members.find((member) => member.id === party.leader) ?? party.members[0];
          const ad = party.ad;
          const kind = validKinds.has(ad?.k) ? ad.k : "any";
          return {
            n: String(ad?.n || `${leaderMember?.name || "Trainer"}'s party`).slice(0, 24),
            g: String(ad?.g || "").slice(0, 60),
            k: kind,
            size: party.members.length,
            lead: String(leaderMember?.name || ""),
            user: String(leaderMember?.user || ""),
            region: String(party.region || "kanto"),
            ch: Number.isFinite(Number(party.ch)) ? Number(party.ch) : 1,
            place: String(leaderMember?.place || `world:${party.region || "kanto"}`),
            ...(ad?.pw ? { lock: 1 } : {}),
          };
        });
      json(res, 200, { ok: true, parties });
      return;
    }

    if (url.pathname === "/api/patreon/link" && (req.method === "POST" || req.method === "DELETE")) {
      if (!auth(req)) { json(res, 401, { reason: "login required" }); return; }
      if (req.method === "DELETE") {
        json(res, 200, { ok: true });
        return;
      }
      json(res, 501, {
        text: "Patreon linking is not configured on this server.",
        error: "Patreon linking is not configured on this server.",
      });
      return;
    }

    const PLAZA_GIFTS = [
      {
        id: "gift_welcome_pack",
        code: "WELCOME",
        title: "Adventurer's Wonder Card",
        text: "A special Mystery Gift care package for trainers in the region!",
        ends: Date.UTC(2030, 0, 1),
        color: "#3d7dca",
        delta: {
          money: 5000,
          items: { ultraBall: 10, maxPotion: 5, revive: 5, rareCandy: 3 },
        },
      },
    ];

    const getUserPlaza = (username) => {
      const key = username.toLowerCase();
      const today = new Date().toISOString().slice(0, 10);
      const saved = plazaState.get(key) ?? {};
      const daily = saved.dailySend?.day === today
        ? saved.dailySend
        : { day: today, sentTo: [], rewarded: 0 };
      return {
        key,
        record: {
          card: saved.card ?? null,
          claimed: Array.isArray(saved.claimed) ? saved.claimed : [],
          meets: Array.isArray(saved.meets) ? saved.meets : [],
          pieces: saved.pieces && typeof saved.pieces === "object" ? saved.pieces : {},
          dailySend: daily,
        },
      };
    };

    if (url.pathname === "/api/plaza" && req.method === "GET") {
      const account = auth(req);
      if (!account) { json(res, 401, { reason: "login required" }); return; }
      const now = Date.now();
      const { record } = getUserPlaza(account.username);
      const claimedSet = new Set(record.claimed);
      const sentSet = new Set(record.dailySend.sentTo.map((u) => u.toLowerCase()));
      const userFriends = friends.get(account.username) ?? friends.get(account.username.toLowerCase()) ?? [];
      const friendCards = userFriends
        .filter((f) => f && f.state === "friend" && f.user)
        .map((f) => {
          const fPlaza = getUserPlaza(f.user).record;
          const fChars = [...characters.values()].filter((c) => c.user.toLowerCase() === f.user.toLowerCase());
          return {
            user: f.user,
            name: fChars[0]?.name || f.user,
            card: fPlaza.card,
            sent: sentSet.has(f.user.toLowerCase()),
          };
        });
      const friendUsers = new Set(friendCards.map((f) => f.user.toLowerCase()));
      const meets = record.meets.map((m) => ({
        ...m,
        friend: friendUsers.has(String(m.user || "").toLowerCase()),
        card: getUserPlaza(m.user || "").record.card ?? m.card ?? null,
      }));
      const gifts = PLAZA_GIFTS.map(({ code: _code, ...g }) => ({ ...g, claimed: claimedSet.has(g.id) }));
      json(res, 200, {
        ok: true,
        now,
        events: calendarEvents(now),
        card: record.card,
        cards: meets.map((m) => m.card).filter(Boolean),
        gifts,
        meets,
        today: { rewarded: record.dailySend.sentTo.length, cap: 10 },
        pieces: record.pieces,
        friends: friendCards,
      });
      return;
    }

    if (url.pathname === "/api/plaza/card" && req.method === "PUT") {
      const account = auth(req);
      if (!account) { json(res, 401, { reason: "login required" }); return; }
      const { key, record } = getUserPlaza(account.username);
      const rawCard = body?.card && typeof body.card === "object" ? body.card : {};
      const card = {
        msg: String(rawCard.msg ?? "").trim().slice(0, 120),
        mon: Number.isInteger(Number(rawCard.mon)) && Number(rawCard.mon) >= 0 ? Number(rawCard.mon) : 0,
        updatedAt: Date.now(),
      };
      plazaState.set(key, { ...record, card });
      saveMap("plaza-state", plazaState);
      json(res, 200, { ok: true, card });
      return;
    }

    if (url.pathname === "/api/plaza/gift" && req.method === "POST") {
      const account = auth(req);
      if (!account) { json(res, 401, { reason: "login required" }); return; }
      const { key, record } = getUserPlaza(account.username);
      const giftId = String(body?.id ?? "").trim();
      const giftCode = String(body?.code ?? "").trim().toUpperCase();
      const gift = PLAZA_GIFTS.find((g) => (giftId && g.id === giftId) || (giftCode && g.code === giftCode))
        ?? (giftId || giftCode ? null : PLAZA_GIFTS[0]);
      if (!gift) {
        json(res, 404, { ok: false, why: "Gift code not found." });
        return;
      }
      if (record.claimed.includes(gift.id)) {
        json(res, 400, { ok: false, why: "You have already claimed this Mystery Gift." });
        return;
      }
      record.claimed.push(gift.id);
      plazaState.set(key, record);
      saveMap("plaza-state", plazaState);
      const mailKey = `user:${key}`;
      const pending = mailQueue.get(mailKey) ?? [];
      pending.push({
        id: `plaza_${gift.id}_${Date.now()}`,
        why: `Mystery Gift: ${gift.title}`,
        delta: gift.delta,
      });
      mailQueue.set(mailKey, pending);
      saveMap("mail-queue", mailQueue);
      notifyPlayer(account.username, { t: "mail", n: pending.length });
      json(res, 200, { ok: true, id: gift.id, title: gift.title, gift: gift.delta });
      return;
    }

    if (url.pathname === "/api/plaza/send" && req.method === "POST") {
      const account = auth(req);
      if (!account) { json(res, 401, { reason: "login required" }); return; }
      const { key, record } = getUserPlaza(account.username);
      const dailyCap = 10;
      const sentSet = new Set(record.dailySend.sentTo.map((u) => u.toLowerCase()));
      const userFriends = (friends.get(account.username) ?? friends.get(key) ?? [])
        .filter((f) => f && f.state === "friend" && f.user);
      const targets = body?.all
        ? userFriends.map((f) => f.user).filter((u) => !sentSet.has(u.toLowerCase()))
        : (body?.user ? [String(body.user).trim()] : []);
      if (!targets.length) {
        json(res, 200, { ok: true, gift: { items: { oranBerry: 1 } }, sent: 0 });
        return;
      }
      let sent = 0;
      const giftDelta = { items: { oranBerry: 1 } };
      for (const targetUser of targets) {
        if (record.dailySend.sentTo.length >= dailyCap) break;
        const lowerTarget = targetUser.toLowerCase();
        if (sentSet.has(lowerTarget) || !users.has(lowerTarget)) continue;
        sentSet.add(lowerTarget);
        record.dailySend.sentTo.push(targetUser);
        const mailKey = `user:${lowerTarget}`;
        const pending = mailQueue.get(mailKey) ?? [];
        pending.push({
          id: `plaza_send_${Date.now()}_${crypto.randomBytes(4).toString("hex")}`,
          why: `Plaza gift from @${account.username}`,
          delta: giftDelta,
        });
        mailQueue.set(mailKey, pending);
        notifyPlayer(targetUser, { t: "mail", n: pending.length });
        sent++;
      }
      if (sent > 0) {
        plazaState.set(key, record);
        saveMap("plaza-state", plazaState);
        saveMap("mail-queue", mailQueue);
      }
      json(res, 200, { ok: true, gift: giftDelta, sent });
      return;
    }
    if (url.pathname === "/api/status" && req.method === "GET") {
      json(res, 200, { status: "on", full: false, closed: false });
      return;
    }
    if (url.pathname === "/api/channels" && req.method === "GET") {
      const region = url.searchParams.get("region") ?? "";
      let players = 0;
      for (const [key, r] of rooms.entries()) {
        if (region && r.region !== region && !key.startsWith(`${region}:`)) continue;
        if (key.includes(":ev:")) continue;
        const parts = key.split(":");
        const chNum = Number(parts.at(-1));
        if (chNum !== 1) continue;
        for (const player of r.values()) {
          if (player?.joined && player.ws?.readyState === 1) players++;
        }
      }
      console.info("[CHANNELS DEBUG] listed channels", {
        region: region || null,
        channelCount: 1,
        players,
      });
      json(res, 200, { channels: [{ n: 1, count: players, fights: false }], share: null, budget: 0, full: false });
      return;
    }

    if (url.pathname === "/api/local-roms" && req.method === "GET") {
      if (!canAccessLocalRomSource(req)) {
        json(res, 403, { error: "local ROM source is only available to localhost" });
        return;
      }
      const dir = path.join(root, "roms-source");
      const supported = new Set([".nds", ".gba", ".gbc", ".gb", ".z64", ".n64", ".ciso", ".iso"]);
      const files = fs.existsSync(dir)
        ? fs.readdirSync(dir, { withFileTypes: true }).filter((entry) => entry.isFile() && supported.has(path.extname(entry.name).toLowerCase())).map(({ name }) => ({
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

    if (url.pathname === "/api/world/edits") {
      const region = url.searchParams.get("region") ?? "";
      if (req.method === "GET") {
        if (url.searchParams.has("stamps")) {
          let stamps;
          try {
            stamps = Object.fromEntries(await getOfficialWorldEditStamps());
          } catch (error) {
            console.error(`[WORLD EDITS] could not load official stamps: ${error.message}`);
            json(res, 502, { error: "world edit stamps unavailable" });
            return;
          }
          for (const [reg, raw] of worldEdits.entries()) {
            stamps[reg] = Math.max(Number(stamps[reg] ?? 0), normalizeRegionEdits(raw).at);
          }
          json(res, 200, { ok: true, stamps });
          return;
        }
        if (!region) {
          let officialStamps;
          try {
            officialStamps = await getOfficialWorldEditStamps();
          } catch (error) {
            console.error(`[WORLD EDITS] could not load official region list: ${error.message}`);
            json(res, 502, { error: "world edit regions unavailable" });
            return;
          }
          const regions = new Set([...officialStamps.keys(), ...worldEdits.keys()]);
          json(res, 200, { ok: true, regions: [...regions].sort().map((reg) => ({ region: reg })) });
          return;
        }

        const { at: localAt, rows: localRows } = normalizeRegionEdits(worldEdits.get(region));
        const layers = url.searchParams.get("layers") ?? "";
        const layerSet = worldEditLayerSet(layers);
        const since = Number(url.searchParams.get("since") ?? 0);
        const hasSince = Number.isFinite(since) && since > 0;
        const matchesRequest = (row, at) => {
          if (!Array.isArray(row)) return false;
          if (hasSince && Number(row[3] ?? at) <= since) return false;
          if (layerSet && !layerSet.has(String(row[0] ?? ""))) return false;
          return true;
        };

        if (isOfficialWorldEditRegion(region)) {
          try {
            const officialStamps = await getOfficialWorldEditStamps();
            const officialStamp = Number(officialStamps.get(region) ?? 0);
            if (officialStamp > 0) {
              const cacheKey = `${region}|${layers}|${hasSince ? since : 0}|${officialStamp}|${localAt}`;
              let output = !hasSince ? getCachedWorldEditResponse(cacheKey) : null;
              if (!output) {
                let payload = null;
                try {
                  payload = await loadCachedOfficialWorldEdits(region, officialStamp);
                } catch (error) {
                  console.error(`[WORLD EDITS] downloaded cache unavailable for ${region}: ${error.message}`);
                }
                if (!payload) {
                  const upstreamUrl = new URL(WORLD_EDITS_UPSTREAM_URL);
                  upstreamUrl.searchParams.set("region", region);
                  if (layers.trim()) upstreamUrl.searchParams.set("layers", layers.trim());
                  if (hasSince) upstreamUrl.searchParams.set("since", String(since));
                  const response = await fetch(upstreamUrl, {
                    headers: { accept: "application/json", "user-agent": "Mozilla/5.0" },
                    signal: AbortSignal.timeout(hasSince || layers.trim() ? 30_000 : 180_000),
                  });
                  if (!response.ok) throw new Error(`official edits returned HTTP ${response.status}`);
                  payload = await response.json();
                  if (!Array.isArray(payload?.rows) || !Number.isSafeInteger(Number(payload.at))) {
                    throw new Error("official edits response has an invalid shape");
                  }
                }

                const officialAt = Number(payload.at);
                const mergedRows = new Map(
                  payload.rows
                    .filter((row) => matchesRequest(row, officialAt))
                    .map((row) => [worldEditRowKey(row), row]),
                );
                for (const row of localRows) {
                  if (matchesRequest(row, localAt)) mergedRows.set(worldEditRowKey(row), row);
                }
                output = JSON.stringify({
                  at: Math.max(officialAt, localAt),
                  finished: true,
                  region,
                  rows: [...mergedRows.values()],
                });
                if (!hasSince) cacheWorldEditResponse(cacheKey, region, output);
              }
              res.writeHead(200, { "content-type": "application/x-ndjson", "cache-control": "no-store" });
              res.end(`${output}\n`);
              return;
            }
          } catch (error) {
            if (localRows.length > 0) {
              console.warn(`[WORLD EDITS] serving local-only rows for ${region}; upstream unavailable: ${error.message}`);
            } else {
              console.error(`[WORLD EDITS] could not load ${region}: ${error.message}`);
              json(res, 502, { error: "world edits unavailable", region });
              return;
            }
          }
        }

        const rows = localRows.filter((row) => matchesRequest(row, localAt));
        res.writeHead(200, { "content-type": "application/x-ndjson", "cache-control": "no-store" });
        res.end(`${JSON.stringify({ at: localAt, finished: true, region, rows })}\n`);
        return;
      }
      if (req.method === "PUT") {
        const account = auth(req);
        if (!account) { json(res, 401, { error: "login required" }); return; }
        if (!isStaff(account)) { json(res, 403, { error: "editor required" }); return; }
        const targetRegion = String(body?.region ?? region).trim();
        const incoming = Array.isArray(body?.rows) ? body.rows : [];
        if (!targetRegion) { json(res, 400, { error: "region required", reason: "region required" }); return; }
        const at = Date.now();
        const existing = normalizeRegionEdits(worldEdits.get(targetRegion));
        const merged = new Map(existing.rows.map((row) => [`${row[0]}|${row[1]}`, row]));
        for (const row of incoming) {
          if (Array.isArray(row) && row.length >= 2) {
            merged.set(`${row[0]}|${row[1]}`, [row[0], row[1], row[2] ?? null, at]);
          }
        }
        worldEdits.set(targetRegion, { at, rows: [...merged.values()] });
        saveMap("world-edits", worldEdits);
        invalidateWorldEditResponseCache(targetRegion);
        json(res, 200, { ok: true, at, regions: [{ region: targetRegion }] });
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

    if (url.pathname === "/api/blocks") {
      const account = auth(req);
      if (!account) { json(res, 401, { reason: "login required" }); return; }
      const owner = account.username.toLowerCase();
      const current = userBlocks.get(owner) ?? [];
      if (req.method === "GET") {
        json(res, 200, { blocks: Array.isArray(current) ? current : [] });
        return;
      }
      if (req.method === "POST") {
        const target = typeof body?.user === "string"
          ? body.user.trim().replace(/^@/, "").toLowerCase()
          : "";
        if (!target || target.length > 80 || /[\u0000-\u001f\u007f]/.test(target) || typeof body?.on !== "boolean") {
          json(res, 400, { ok: false, reason: "invalid block request" });
          return;
        }
        if (target === owner) {
          json(res, 400, { ok: false, reason: "cannot block yourself" });
          return;
        }
        const blocks = Array.isArray(current) ? [...current] : [];
        const existingIndex = blocks.findIndex((entry) => {
          const user = typeof entry === "string" ? entry : entry?.user;
          return typeof user === "string" && user.trim().toLowerCase() === target;
        });
        if (body.on && existingIndex === -1) {
          if (blocks.length >= 500) {
            json(res, 409, { ok: false, reason: "block list is full" });
            return;
          }
          blocks.push({ user: target });
        } else if (!body.on && existingIndex !== -1) {
          blocks.splice(existingIndex, 1);
        }
        userBlocks.set(owner, blocks);
        saveMap("user-blocks", userBlocks);
        json(res, 200, { ok: true, user: target });
        return;
      }
    }

    if (url.pathname === "/api/letters") {
      const account = auth(req);
      if (!account) { json(res, 401, { reason: "login required" }); return; }
      const lower = account.username.toLowerCase();
      const userLetters = lower === account.username
        ? [...(letters.get(lower) ?? [])]
        : [...(letters.get(lower) ?? []), ...(letters.get(account.username) ?? [])];
      if (userLetters.length > 0) {
        letters.delete(lower);
        if (lower !== account.username) letters.delete(account.username);
        saveMap("letters", letters);
      }
      json(res, 200, { ok: true, letters: userLetters });
      return;
    }

    if (url.pathname === "/api/letter") {
      const account = auth(req);
      if (!account) { json(res, 401, { reason: "login required" }); return; }
      if (req.method === "POST") {
        const senderLower = account.username.toLowerCase();
        const resolveRecipient = (raw) => {
          let value = String(raw ?? "").trim();
          const parenMatch = value.match(/\(@([^)]+)\)\s*$/);
          if (parenMatch) value = parenMatch[1];
          const cleaned = value.replace(/^@/, "").trim().toLowerCase();
          if (!cleaned) return null;
          if (users.has(cleaned)) return cleaned;
          for (const charRecord of characters.values()) {
            if (charRecord?.name?.toLowerCase() === cleaned && charRecord.user) {
              return String(charRecord.user).toLowerCase();
            }
          }
          return cleaned;
        };

        const isGroup = Array.isArray(body?.to);
        const rawRecipients = isGroup ? body.to : [body?.to];
        const recipients = [...new Set(rawRecipients.map(resolveRecipient).filter(Boolean))]
          .filter((rec) => !isGroup || rec !== senderLower);
        if (recipients.length === 0) {
          json(res, 400, { ok: false, text: "No valid recipients." });
          return;
        }

        const text = typeof body?.text === "string" ? body.text.slice(0, 1000) : "";
        const react = typeof body?.react === "string" && body.react ? body.react.slice(0, 32) : null;
        if (!text.trim() && !react) {
          json(res, 400, { ok: false, text: "Message text is required." });
          return;
        }

        const rawSenderChar = characters.get(body?.char ?? "");
        const senderChar = rawSenderChar && rawSenderChar.user?.toLowerCase() === senderLower ? rawSenderChar : null;
        const grp = isGroup
          ? [...new Set([senderLower, ...recipients])]
          : (Array.isArray(body?.grp) ? body.grp : null);
        const now = Date.now();
        for (const recipient of recipients) {
          const newLetter = {
            id: crypto.randomBytes(8).toString("hex"),
            user: account.username,
            name: senderChar?.name ?? account.username,
            text,
            react,
            at: now,
            grp,
          };
          const current = letters.get(recipient) ?? [];
          letters.set(recipient, [...current, newLetter]);
        }
        saveMap("letters", letters);

        for (const recipient of recipients) {
          notifyPlayer(recipient, { t: "letter" });
          notifyPlayer(recipient, { t: "mail", n: 1, char: recipient });
        }
        json(res, 200, { ok: true });
        return;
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
      const charId = String(url.searchParams.get("char") ?? body?.char ?? "").trim();
      if (!charId || characters.get(charId)?.user !== account.username) {
        json(res, 200, { ok: true, tickets: [] });
        return;
      }
      const issued = Date.now();
      const tickets = Array.from({ length: 4 }, () => ({
        id: crypto.randomBytes(12).toString("hex"),
        char: charId,
        seed: crypto.randomBytes(16).toString("hex"),
        issued,
      }));
      json(res, 200, { ok: true, tickets });
      return;
    }

    if (url.pathname === "/api/stalls") {
      const requestedPlace = url.searchParams.get("place") ?? "";
      const place = normalizeStallPlace(requestedPlace);
      if (!place) {
        json(res, 200, { ok: true, place: requestedPlace, list: [] });
        return;
      }
      const list = expireStalls(place);
      json(res, 200, { ok: true, place, list: list.map(publicStall) });
      return;
    }

    if (url.pathname === "/api/stall") {
      if (req.method !== "POST") {
        json(res, 405, { ok: false, text: "Stall changes must use POST." });
        return;
      }
      const account = auth(req);
      if (!account) { json(res, 401, { reason: "login required" }); return; }
      const op = String(body?.op ?? "open");
      const charId = String(body?.char ?? "");
      const character = characters.get(charId);
      if (!charId || character?.user !== account.username) {
        json(res, 403, { ok: false, text: "Wrong character." });
        return;
      }
      const saveKey = `${charId}:MAIN`;
      let originalSave = saves.get(saveKey);
      if (!originalSave?.data || typeof originalSave.data !== "object") {
        json(res, 404, { ok: false, text: "Character save not found." });
        return;
      }

      if (op === "open") {
        const place = normalizeStallPlace(body?.place);
        if (!place) {
          json(res, 400, { ok: false, text: "Choose a valid world place for the stall." });
          return;
        }
        expireStalls(place);
        originalSave = saves.get(saveKey);
        if (!originalSave?.data || typeof originalSave.data !== "object") {
          json(res, 404, { ok: false, text: "Character save not found." });
          return;
        }
        const current = stallListFor(place);
        if ([...stalls.values()].some((list) => Array.isArray(list) && list.some((stall) => stallOwnerChar(stall) === charId))) {
          json(res, 409, { ok: false, text: "You already have an open stall. Close it before opening another." });
          return;
        }
        if (!Array.isArray(body?.lots) || body.lots.length < 1 || body.lots.length > 12) {
          json(res, 400, { ok: false, text: "A stall needs between 1 and 12 items for sale." });
          return;
        }

        const data = structuredClone(originalSave.data);
        const keeperUid = typeof body?.keeper?.uid === "string" ? body.keeper.uid : "";
        const keeper = findSavedMon(data, keeperUid);
        if (!keeper || keeper.field !== "party") {
          json(res, 409, { ok: false, text: "The chosen Pokémon to mind the stall is no longer in your party." });
          return;
        }
        const keeperMon = keeper.mon;
        const seenMons = new Set([keeperUid]);
        const lots = [];
        const moves = [{ uid: keeperUid, to: "gone" }];
        const itemsDelta = {};
        const bag = mutableSaveBag(data);

        for (const input of body.lots) {
          const price = Number(input?.price);
          if (!Number.isSafeInteger(price) || price < 1) {
            json(res, 400, { ok: false, text: "Every stall item needs a valid whole-number price." });
            return;
          }
          if (input?.mon) {
            const uid = typeof input.mon.uid === "string" ? input.mon.uid : "";
            const mon = uid && !seenMons.has(uid) ? removeSavedMon(data, uid) : null;
            if (!mon) {
              json(res, 409, { ok: false, text: "A Pokémon in your stall is no longer available." });
              return;
            }
            seenMons.add(uid);
            lots.push({ mon, n: 1, price });
            moves.push({ uid, to: "gone" });
            continue;
          }
          const item = typeof input?.item === "string" ? input.item : "";
          const qty = Number(input?.n);
          if (!/^[a-zA-Z0-9._-]{1,64}$/.test(item) || !Number.isSafeInteger(qty) || qty < 1 || qty > 999) {
            json(res, 400, { ok: false, text: "A stall item or quantity is invalid." });
            return;
          }
          const count = Number(bag[item] ?? 0);
          if (!Number.isSafeInteger(count) || count < qty) {
            json(res, 409, { ok: false, text: `You do not have ${qty} ${item} to sell.` });
            return;
          }
          const remaining = count - qty;
          if (remaining > 0) bag[item] = remaining;
          else delete bag[item];
          itemsDelta[item] = (itemsDelta[item] ?? 0) - qty;
          lots.push({ item, n: qty, price });
        }
        if (!removeSavedMon(data, keeperUid)) {
          json(res, 409, { ok: false, text: "The chosen Pokémon to mind the stall is no longer in your party." });
          return;
        }

        const now = Date.now();
        const stall = {
          id: crypto.randomBytes(10).toString("hex"),
          owner: account.username,
          ownerName: character.name,
          ownerChar: charId,
          _ownerChar: charId,
          _escrowed: true,
          _keeperMon: keeperMon,
          title: typeof body?.title === "string" ? body.title.trim().slice(0, 24) || "Player Stall" : "Player Stall",
          place,
          x: Number.isFinite(Number(body?.x)) ? Number(body.x) : 0,
          z: Number.isFinite(Number(body?.z)) ? Number(body.z) : 0,
          f: Number.isFinite(Number(body?.f)) ? Number(body.f) : 0,
          keeper: [Number(keeperMon.national ?? 0), false],
          lots,
          till: 0,
          createdAt: now,
          updatedAt: now,
          expiresAt: now + STALL_LIFETIME_MS,
        };
        const openDelta = {};
        if (Object.keys(itemsDelta).length > 0) openDelta.items = itemsDelta;
        openDelta.moves = moves;
        data.progress = data.progress && typeof data.progress === "object" ? data.progress : {};
        const market = data.progress.market;
        if (market && typeof market === "object") {
          const canonPlace = place;
          const townHint = typeof body?.town === "string" ? body.town : "";
          const matchingKey = townHint
            ? `${canonPlace}|${townHint}`
            : Object.keys(market.permitWait ?? {}).find((k) => k.startsWith(`${canonPlace}|`) && Array.isArray(market.permitWait[k]) && market.permitWait[k].length > 0);
          const curUntil = matchingKey ? Number(market.permits?.[matchingKey] ?? 0) : 0;
          const waitArr = matchingKey && Array.isArray(market.permitWait?.[matchingKey]) ? market.permitWait[matchingKey] : [];
          if (matchingKey && curUntil <= Date.now() && waitArr.length > 0) {
            const seasonDurationMs = 28 * 1_800_000 / 48; // matches client C8 (~17.5 min per game season; keep >=24h for comfort)
            const nextUntil = Date.now() + Math.max(seasonDurationMs, 24 * 3_600_000);
            const restWait = waitArr.slice(1);
            market.permits = { ...(market.permits ?? {}), [matchingKey]: nextUntil };
            if (restWait.length > 0) market.permitWait[matchingKey] = restWait;
            else delete market.permitWait[matchingKey];
            openDelta.townPermit = [matchingKey, nextUntil];
            openDelta.permitWait = [matchingKey, restWait];
          }
        }
        const rev = (originalSave.rev ?? 0) + 1;
        const nextSaves = new Map(saves);
        nextSaves.set(saveKey, { ...originalSave, data, rev, savedAt: now });
        const nextStalls = new Map(stalls);
        nextStalls.delete(place.replace(":", "-"));
        const next = [...current, stall];
        nextStalls.set(place, next);
        persistStallState(nextSaves, nextStalls);
        broadcastToRoom(place, { t: "stalls", place, list: next.map(publicStall) });
        json(res, 200, {
          ok: true,
          id: `stall_open_${crypto.randomBytes(10).toString("hex")}`,
          why: "stall opened",
          delta: openDelta,
          rev,
          place,
          list: next.map(publicStall),
        });
        return;
      }

      let targetPlace = "";
      let targetList = [];
      let stall = null;
      if (op === "buy") {
        for (const [key, list] of stalls) {
          const found = Array.isArray(list) ? list.find((entry) => entry.id === body?.id) : null;
          if (found) {
            stall = found;
            targetPlace = normalizeStallPlace(found.place ?? key) ?? key;
            targetList = list;
            break;
          }
        }
      } else {
        for (const [key, list] of stalls) {
          const found = Array.isArray(list) ? list.find((entry) => stallOwnerChar(entry) === charId) : null;
          if (found) {
            stall = found;
            targetPlace = normalizeStallPlace(found.place ?? key) ?? key;
            targetList = list;
            break;
          }
        }
      }
      if (stall && targetPlace.startsWith("world:")) {
        expireStalls(targetPlace);
        targetList = stallListFor(targetPlace);
        stall = op === "buy"
          ? targetList.find((entry) => entry.id === body?.id)
          : targetList.find((entry) => stallOwnerChar(entry) === charId);
      }
      if (!stall) {
        json(res, 404, { ok: false, text: "That stall is no longer open." });
        return;
      }
      targetList = targetList.map((entry) => structuredClone(entry));
      stall = op === "buy"
        ? targetList.find((entry) => entry.id === body?.id)
        : targetList.find((entry) => stallOwnerChar(entry) === charId);
      if (!stall) {
        json(res, 404, { ok: false, text: "That stall is no longer open." });
        return;
      }

      if (op === "edit" || op === "close" || op === "till") {
        if (stallOwnerChar(stall) !== charId) {
          json(res, 403, { ok: false, text: "You can only manage your own stall." });
          return;
        }
      }
      if (op === "buy" && stallOwnerChar(stall) === charId) {
        json(res, 400, { ok: false, text: "You cannot buy items from your own stall." });
        return;
      }

      const sellerCharId = stallOwnerChar(stall);
      const sellerSaveKey = `${sellerCharId}:MAIN`;
      const sellerSave = saves.get(sellerSaveKey);

      if (op === "edit") {
        if (!stall._escrowed) {
          json(res, 409, { ok: false, text: "Close this older stall and open it again before editing it." });
          return;
        }
        if (!Array.isArray(body?.keep) || body.keep.length < 1) {
          json(res, 400, { ok: false, text: "Keep at least one item for sale, or close the stall." });
          return;
        }
        const keep = new Map();
        for (const entry of body.keep) {
          const index = Number(entry?.i);
          const price = Number(entry?.price);
          if (!Number.isInteger(index) || index < 0 || index >= stall.lots.length
            || keep.has(index) || !Number.isSafeInteger(price) || price < 1) {
            json(res, 400, { ok: false, text: "The stall changes contain an invalid item or price." });
            return;
          }
          keep.set(index, price);
        }
        if (!sellerSave?.data || typeof sellerSave.data !== "object") {
          json(res, 404, { ok: false, text: "The stall owner's save could not be found." });
          return;
        }
        const data = structuredClone(sellerSave.data);
        const keptLots = [];
        const returnedLots = [];
        for (let index = 0; index < stall.lots.length; index++) {
          const lot = stall.lots[index];
          if (keep.has(index) && Number(lot.n ?? 1) > 0) keptLots.push({ ...lot, price: keep.get(index) });
          else returnedLots.push(lot);
        }
        if (keptLots.length === 0) {
          json(res, 400, { ok: false, text: "Keep at least one item for sale, or close the stall." });
          return;
        }
        const delta = restoreStallStock(data, { _escrowed: true, lots: returnedLots });
        stall.lots = keptLots;
        if (typeof body?.title === "string") stall.title = body.title.trim().slice(0, 24) || "Player Stall";
        stall.updatedAt = Date.now();
        const rev = (sellerSave.rev ?? 0) + 1;
        const nextSaves = new Map(saves);
        nextSaves.set(sellerSaveKey, { ...sellerSave, data, rev, savedAt: Date.now() });
        const nextStalls = new Map(stalls);
        nextStalls.set(targetPlace, targetList);
        nextStalls.delete(targetPlace.replace(":", "-"));
        persistStallState(nextSaves, nextStalls);
        const list = targetList.map(publicStall);
        broadcastToRoom(targetPlace, { t: "stalls", place: targetPlace, list });
        json(res, 200, { ok: true, id: `stall_edit_${crypto.randomBytes(10).toString("hex")}`, why: "stall updated", delta, rev, place: targetPlace, list });
        return;
      }

      if (op === "close") {
        if (!sellerSave?.data || typeof sellerSave.data !== "object") {
          json(res, 404, { ok: false, text: "The stall owner's save could not be found." });
          return;
        }
        if (!canCreditStallMoney(sellerSave.data, Number(stall.till ?? 0))) {
          json(res, 409, { ok: false, text: "The stall till cannot be added to the current balance." });
          return;
        }
        const data = structuredClone(sellerSave.data);
        const delta = restoreStallStock(data, stall);
        const next = targetList.filter((entry) => entry.id !== stall.id);
        const rev = (sellerSave.rev ?? 0) + 1;
        const nextSaves = new Map(saves);
        nextSaves.set(sellerSaveKey, { ...sellerSave, data, rev, savedAt: Date.now() });
        const nextStalls = new Map(stalls);
        if (next.length > 0) nextStalls.set(targetPlace, next);
        else nextStalls.delete(targetPlace);
        nextStalls.delete(targetPlace.replace(":", "-"));
        persistStallState(nextSaves, nextStalls);
        const list = next.map(publicStall);
        broadcastToRoom(targetPlace, { t: "stalls", place: targetPlace, list });
        json(res, 200, { ok: true, id: `stall_close_${crypto.randomBytes(10).toString("hex")}`, why: "stall closed", delta, rev, place: targetPlace, list });
        return;
      }

      if (op === "till") {
        if (!sellerSave?.data || typeof sellerSave.data !== "object") {
          json(res, 404, { ok: false, text: "The stall owner's save could not be found." });
          return;
        }
        const tillAmount = Number(stall.till ?? 0);
        if (!canCreditStallMoney(sellerSave.data, tillAmount)) {
          json(res, 409, { ok: false, text: "The stall till has an invalid balance." });
          return;
        }
        const data = structuredClone(sellerSave.data);
        data.progress = data.progress && typeof data.progress === "object" ? data.progress : {};
        data.progress.money = Number(data.progress.money ?? 0) + tillAmount;
        stall.till = 0;
        const rev = (sellerSave.rev ?? 0) + 1;
        const nextSaves = new Map(saves);
        nextSaves.set(sellerSaveKey, { ...sellerSave, data, rev, savedAt: Date.now() });
        const nextStalls = new Map(stalls);
        nextStalls.set(targetPlace, targetList);
        nextStalls.delete(targetPlace.replace(":", "-"));
        persistStallState(nextSaves, nextStalls);
        json(res, 200, {
          ok: true,
          id: `stall_till_${crypto.randomBytes(10).toString("hex")}`,
          why: "stall till collected",
          delta: { money: tillAmount },
          rev,
          place: targetPlace,
          list: targetList.map(publicStall),
        });
        return;
      }

      if (op === "buy") {
        if (!stall._escrowed) {
          json(res, 409, { ok: false, text: "This older stall must be closed and reopened before it can sell." });
          return;
        }
        const buyerChar = characters.get(charId);
        if (!buyerChar || buyerChar.user !== account.username) {
          json(res, 403, { ok: false, text: "Wrong buyer character." });
          return;
        }
        const buyerSaveKey = `${charId}:MAIN`;
        const buyerSave = saves.get(buyerSaveKey);
        if (!buyerSave?.data || typeof buyerSave.data !== "object") {
          json(res, 404, { ok: false, text: "Character save not found." });
          return;
        }
        const lotIndex = Number(body?.lot);
        const lot = Number.isInteger(lotIndex) ? stall.lots?.[lotIndex] : null;
        if (!lot) {
          json(res, 409, { ok: false, text: "That item has already been sold." });
          return;
        }
        const qty = Number(body?.n ?? 1);
        const available = Number(lot.n ?? 1);
        const price = Number(lot.price);
        if (!Number.isSafeInteger(qty) || qty < 1 || !Number.isSafeInteger(available) || available < qty
          || !Number.isSafeInteger(price) || price < 1
          || (body?.price !== undefined && Number(body.price) !== price)) {
          json(res, 409, { ok: false, text: "That item or its price has changed. Please check the stall again." });
          return;
        }
        const totalPrice = price * qty;
        if (!Number.isSafeInteger(totalPrice)) {
          json(res, 400, { ok: false, text: "The total price is invalid." });
          return;
        }
        const nextTill = Number(stall.till ?? 0) + totalPrice;
        if (!Number.isSafeInteger(stall.till ?? 0) || (stall.till ?? 0) < 0 || !Number.isSafeInteger(nextTill)) {
          json(res, 409, { ok: false, text: "The stall till has reached its balance limit." });
          return;
        }
        const data = structuredClone(buyerSave.data);
        data.progress = data.progress && typeof data.progress === "object" ? data.progress : {};
        const money = Number(data.progress.money ?? 0);
        if (!Number.isSafeInteger(money) || money < totalPrice) {
          json(res, 409, { ok: false, text: "You do not have enough money." });
          return;
        }
        data.progress.money = money - totalPrice;
        const delta = { money: -totalPrice };
        if (lot.mon) {
          if (!addSavedMon(data, lot.mon)) {
            json(res, 409, { ok: false, text: "That Pokémon is already in your save." });
            return;
          }
          delta.give = [lot.mon];
          stall.lots.splice(lotIndex, 1);
        } else {
          if (typeof lot.item !== "string") {
            json(res, 409, { ok: false, text: "That stall item is invalid." });
            return;
          }
          const bag = mutableSaveBag(data);
          bag[lot.item] = Number(bag[lot.item] ?? 0) + qty;
          delta.items = { [lot.item]: qty };
          lot.n = available - qty;
          if (lot.n <= 0) stall.lots.splice(lotIndex, 1);
        }
        stall.till = nextTill;
        const rev = (buyerSave.rev ?? 0) + 1;
        const nextSaves = new Map(saves);
        nextSaves.set(buyerSaveKey, { ...buyerSave, data, rev, savedAt: Date.now() });
        const nextStalls = new Map(stalls);
        nextStalls.set(targetPlace, targetList);
        nextStalls.delete(targetPlace.replace(":", "-"));
        persistStallState(nextSaves, nextStalls);
        const whatName = lot.mon ? (lot.mon.nick || "Pokémon") : (lot.item || "item");
        notifyPlayer(sellerCharId, {
          t: "sold",
          by: buyerChar?.name ?? "A customer",
          what: whatName,
          n: qty,
          price: totalPrice,
        });

        const list = targetList.map(publicStall);
        broadcastToRoom(targetPlace, { t: "stalls", place: targetPlace, list });
        json(res, 200, {
          ok: true,
          id: `stall_buy_${crypto.randomBytes(10).toString("hex")}`,
          why: "bought",
          delta,
          rev,
          place: targetPlace,
          list,
        });
        return;
      }

      json(res, 400, { ok: false, text: "Unknown stall operation." });
      return;
    }

    const SILPH_BALL_COSTS = {
      pokeBall: 500, premierBall: 800, greatBall: 1200, netBall: 2000, diveBall: 2000,
      nestBall: 2000, repeatBall: 2000, timerBall: 2000, ultraBall: 2500, luxuryBall: 3000,
    };
    const SILPH_BEAM_COSTS = {
      ember: 6000, frost: 6000, verdant: 6000, aurora: 9000, shadow: 9000, starlight: 15000,
    };

    if (url.pathname === "/api/silph") {
      const account = auth(req);
      if (!account) { json(res, 401, { reason: "login required" }); return; }
      const charId = String(body?.char ?? "");
      if (!charId || characters.get(charId)?.user !== account.username) {
        json(res, 403, { ok: false, text: "Wrong character." });
        return;
      }
      const saveKey = `${charId}:MAIN`;
      const save = saves.get(saveKey);
      if (!save?.data || typeof save.data !== "object") {
        json(res, 404, { ok: false, text: "Character save not found." });
        return;
      }
      const ref = body?.ref && typeof body.ref === "object" ? body.ref : {};
      const rev = Math.max(Number(body?.rev ?? 0), Number(save.rev ?? 0)) + 1;
      const id = "silph_" + Date.now();

      let cost = 0;
      const patch = {};
      let clearBeam = false;
      let clearDura = false;
      const itemsDelta = {};
      if (body?.beam !== undefined) {
        const beam = String(body.beam ?? "");
        if (beam && !Object.hasOwn(SILPH_BEAM_COSTS, beam)) {
          json(res, 400, { ok: false, text: "Unknown beam." });
          return;
        }
        cost = beam ? SILPH_BEAM_COSTS[beam] : 500;
        if (beam) patch.beam = beam;
        else clearBeam = true;
      } else {
        const ball = String(body?.ball ?? "pokeBall");
        if (body?.own) {
          if (!/^[a-zA-Z0-9]{1,24}$/.test(ball)) {
            json(res, 400, { ok: false, text: "Invalid ball." });
            return;
          }
          cost = 300;
          itemsDelta[ball] = -1;
        } else {
          if (!Object.hasOwn(SILPH_BALL_COSTS, ball)) {
            json(res, 400, { ok: false, text: "Unknown ball." });
            return;
          }
          cost = SILPH_BALL_COSTS[ball];
        }
        patch.ball = ball;
        clearDura = true;
      }

      const money = Number(save.data?.progress?.money ?? 0);
      if (money < cost) {
        json(res, 400, { ok: false, text: "Not enough money." });
        return;
      }

      const nextData = structuredClone(save.data);
      nextData.progress = nextData.progress && typeof nextData.progress === "object" ? nextData.progress : {};
      nextData.progress.money = money - cost;

      if (body?.own && patch.ball) {
        const ballKey = patch.ball;
        const bagObj = nextData.bag && typeof nextData.bag === "object" && !Array.isArray(nextData.bag) ? nextData.bag : null;
        const itemsObj = nextData.items && typeof nextData.items === "object" && !Array.isArray(nextData.items) ? nextData.items : null;
        const bagSource = bagObj && bagObj[ballKey] !== undefined
          ? bagObj
          : (itemsObj && itemsObj[ballKey] !== undefined ? itemsObj : (bagObj ?? itemsObj));
        const bagCount = Number(bagSource?.[ballKey] ?? 0);
        if (bagCount < 1) {
          json(res, 400, { ok: false, text: "You do not have that ball in your Bag." });
          return;
        }
        const remaining = bagCount - 1;
        if (remaining > 0) bagSource[ballKey] = remaining;
        else delete bagSource[ballKey];
      }

      const primaryKey = ref?.from === "box" ? "box" : "party";
      const secondaryKey = primaryKey === "party" ? "box" : "party";
      const findTarget = (key) => {
        const list = Array.isArray(nextData[key]) ? nextData[key] : null;
        if (!list) return null;
        if (ref?.uid) {
          const uidIdx = list.findIndex((m) => m && typeof m === "object" && !Array.isArray(m) && m.uid === ref.uid);
          return uidIdx >= 0 ? { key, list, idx: uidIdx } : null;
        }
        if (key === primaryKey && Number.isInteger(ref?.i) && ref.i >= 0 && ref.i < list.length && list[ref.i]) {
          return { key, list, idx: ref.i };
        }
        return null;
      };
      const target = findTarget(primaryKey) ?? (ref?.uid ? findTarget(secondaryKey) : null);
      if (!target) {
        json(res, 404, { ok: false, text: "That Pokémon was not found in your save." });
        return;
      }

      const rawMon = target.list[target.idx];
      const updatedMon = Array.isArray(rawMon)
        ? { national: rawMon[0], level: rawMon[1], ...patch }
        : { ...rawMon, ...patch };
      if (clearBeam) delete updatedMon.beam;
      if (clearDura) delete updatedMon.dura;
      target.list[target.idx] = updatedMon;

      saves.set(saveKey, { ...save, data: nextData, rev, savedAt: Date.now() });
      saveMap("saves", saves);

      const resolvedRef = {
        ...ref,
        from: target.key,
        i: target.idx,
        ...(updatedMon.uid ? { uid: updatedMon.uid } : {}),
      };
      const delta = {
        money: -cost,
        ...(Object.keys(itemsDelta).length ? { items: itemsDelta } : {}),
        edit: [{ ref: resolvedRef, mon: updatedMon }],
      };
      json(res, 200, { ok: true, id, why: "Silph Co.: a new ball", delta, rev });
      return;
    }

    if (url.pathname === "/api/player-report" && req.method === "POST") {
      const account = auth(req);
      if (!account) { json(res, 401, { reason: "login required" }); return; }
      const target = typeof body?.user === "string" ? body.user.trim().replace(/^@/, "") : "";
      const reason = typeof body?.reason === "string" ? body.reason.trim() : "";
      if (!target || target.length > 80 || !reason || reason.length > 120 || /[\u0000-\u001f\u007f]/.test(target)) {
        json(res, 400, { ok: false, reason: "user and report reason are required" });
        return;
      }
      if (target.toLowerCase() === account.username.toLowerCase()) {
        json(res, 400, { ok: false, reason: "cannot report yourself" });
        return;
      }
      const reportId = crypto.randomBytes(6).toString("hex");
      reports.set(reportId, {
        id: reportId,
        body: {
          type: "player",
          by: account.username,
          user: target,
          reason,
          ...(typeof body?.note === "string" && body.note.trim() ? { note: body.note.trim().slice(0, 1000) } : {}),
          ...(["string", "number"].includes(typeof body?.line) ? { line: String(body.line).slice(0, 120) } : {}),
          ...(["string", "number"].includes(typeof body?.ch) ? { ch: String(body.ch).slice(0, 40) } : {}),
          ...(typeof body?.text === "string" ? { text: body.text.slice(0, 1000) } : {}),
        },
        at: Date.now(),
      });
      saveMap("reports", reports);
      json(res, 200, { ok: true, id: reportId });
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
        creditRankedOutcome(charId, findSocketForChar(charId));
        creditRankedOutcome(matchedEntry.char.id, findSocketForChar(matchedEntry.char.id));
        return;
      }

      const timer = setTimeout(() => {
        matchmakingQueue.delete(charId);
        creditRankedOutcome(charId, findSocketForChar(charId));
        if (!res.writableEnded) {
          json(res, 200, { matched: null, text: "Nobody else is looking for a battle right now. Try again in a while!" });
        }
      }, 10_000);

      req.on("close", () => {
        if (matchmakingQueue.has(charId)) {
          clearTimeout(timer);
          matchmakingQueue.delete(charId);
        }
      });

      matchmakingQueue.set(charId, { account, char, place, format, channel, res, timer });
      return true;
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

      const enrichRating = (entry, fallbackElo = 1000) => {
        const rating = Number(entry?.rating ?? entry?.elo ?? fallbackElo);
        const wins = Number(entry?.wins ?? 0);
        const losses = Number(entry?.losses ?? 0);
        const games = Number(entry?.games ?? (wins + losses));
        const peak = Number(entry?.peak ?? rating);
        const streak = Number(entry?.streak ?? 0);
        return { elo: rating, rating, wins, losses, games, peak, streak };
      };

      if (charId && !format) {
        const ratings = {
          standard: enrichRating(null, 1200),
          singles: enrichRating(null, 1000),
          doubles: enrichRating(null, 1000),
          triples: enrichRating(null, 1000),
          tower: enrichRating(null, 1000),
          frontier: enrichRating(null, 1000),
        };
        const char = characters.get(charId);
        if (char?.ratings) {
          for (const [fmt, val] of Object.entries(char.ratings)) {
            ratings[fmt] = enrichRating(val, 1000);
          }
        }
        json(res, 200, { ok: true, ratings });
        return;
      }

      if (format) {
        const ranked = [];
        for (const [cId, c] of characters.entries()) {
          const stats = enrichRating(c?.ratings?.[format], 1000);
          if (stats.games <= 0) continue;
          const accountRec = users.get(String(c.user || "").toLowerCase());
          ranked.push({
            rank: 0,
            id: cId,
            user: c.user,
            name: c.name,
            rating: stats.rating,
            games: stats.games,
            peak: stats.peak,
            streak: stats.streak,
            ...(accountRec?.flair ? { fl: accountRec.flair } : {}),
            ...(accountRec?.country ? { cc: accountRec.country } : {}),
          });
        }
        ranked.sort((a, b) => b.rating - a.rating || b.games - a.games || a.name.localeCompare(b.name));
        ranked.forEach((item, idx) => { item.rank = idx + 1; });
        const top = ranked.slice(0, 50);
        let mine = null;
        if (charId) {
          const found = ranked.find((x) => x.id === charId);
          if (found) {
            mine = { rating: found.rating, rank: found.rank, games: found.games, peak: found.peak, streak: found.streak };
          } else {
            const ownStats = enrichRating(characters.get(charId)?.ratings?.[format], 1000);
            mine = { rating: ownStats.rating, rank: 0, games: ownStats.games, peak: ownStats.peak, streak: ownStats.streak };
          }
        }
        json(res, 200, { ok: true, format, top, mine, ladder: top, you: mine });
        return;
      }

      json(res, 200, { ok: true, top: [], mine: null, ladder: [], you: null });
      return;
    }

    if (url.pathname === "/api/card" && req.method === "GET") {
      const targetCharId = (url.searchParams.get("char") ?? "").trim();
      const targetUserParam = (url.searchParams.get("user") ?? "").trim();
      let leadChar = targetCharId ? characters.get(targetCharId) : null;
      const targetUser = (leadChar?.user || targetUserParam).trim();
      if (!targetUser) {
        json(res, 400, { reason: "user or char parameter required" });
        return;
      }
      if (!leadChar) {
        const charList = [...characters.values()].filter((c) => c.user.toLowerCase() === targetUser.toLowerCase());
        leadChar = charList[0] ?? null;
      }
      const accountRec = users.get(targetUser.toLowerCase());
      const saveRecord = leadChar ? (saves.get(`${leadChar.id}:MAIN`) ?? saves.get(leadChar.id)) : null;
      const saveData = saveRecord?.data ?? {};
      const progress = saveData.progress ?? {};
      const rawFlags = Array.isArray(progress.flags) ? progress.flags : [];
      const cardFlags = rawFlags.filter((f) => typeof f === "string" && (f.startsWith("ribbon.") || f.startsWith("medal.") || f.startsWith("trophy."))).slice(0, 160);
      const badges = extractBadgeIds(progress);
      const towerBest = progress.tower?.best && typeof progress.tower.best === "object"
        ? Math.max(0, ...Object.values(progress.tower.best).map((v) => Number(v) || 0))
        : 0;
      const questsCount = Array.isArray(saveData.quests?.done) ? saveData.quests.done.length : 0;
      const placesCount = rawFlags.filter((f) => typeof f === "string" && f.startsWith("discover.")).length;
      const joinedAt = Number(leadChar?.createdAt);
      const wornTitle = leadChar ? charQuests.get(leadChar.id)?.wornTitle : null;

      const card = {
        money: Math.max(0, Math.min(1e9, Math.floor(Number(progress.money) || 0))),
        seen: progress.hasDex ? Math.min(5000, uniqueProgressCount(progress.seen)) : -1,
        caught: Math.min(5000, uniqueProgressCount(progress.caught)),
        badges,
        flags: cardFlags,
        quests: Math.min(100000, questsCount),
        places: Math.min(100000, placesCount),
        tower: Math.min(1000000, towerBest),
        bp: Math.max(0, Math.min(1e9, Math.floor(Number(progress.tower?.points) || 0))),
        ...(Number.isFinite(joinedAt) && joinedAt >= 17e11 && joinedAt <= 4e12 ? { joined: joinedAt } : {}),
      };

      json(res, 200, {
        ok: true,
        name: leadChar?.name || targetUser,
        user: targetUser,
        card,
        ...(typeof wornTitle === "string" && wornTitle ? { ti: wornTitle } : {}),
        ...(accountRec?.country ? { cc: accountRec.country } : {}),
        ...(accountRec?.flair ? { fl: accountRec.flair } : {}),
        ...(saveData.look ? { look: saveData.look } : {}),
      });
      return;
    }

    if (url.pathname === "/api/tourneys" && req.method === "GET") {
      const charId = url.searchParams.get("char") ?? "";
      const list = [...tourneys.values()].map((t) => {
        const entries = Array.isArray(t.entries) ? t.entries : [];
        return {
          id: t.id,
          cup: t.cup || "poke",
          format: t.format || "singles",
          state: t.state || "open",
          start: t.start || Date.now() + 3600000,
          entries: entries.length,
          mine: Boolean(charId && entries.includes(charId)),
        };
      });
      json(res, 200, { list });
      return;
    }

    if (url.pathname === "/api/tourney" && req.method === "GET") {
      const id = url.searchParams.get("id") ?? "";
      const charId = url.searchParams.get("char") ?? "";
      const t = tourneys.get(id);
      if (!t) {
        json(res, 404, { reason: "tourney not found" });
        return;
      }
      const entries = Array.isArray(t.entries) ? t.entries : [];
      json(res, 200, {
        id: t.id,
        cup: t.cup || "poke",
        format: t.format || "singles",
        state: t.state || "open",
        start: t.start || Date.now() + 3600000,
        entries: entries.length,
        mine: Boolean(charId && entries.includes(charId)),
        rounds: Array.isArray(t.rounds) ? t.rounds : [],
        winner: t.winner ?? null,
      });
      return;
    }

    if (url.pathname === "/api/ping" && req.method === "GET") {
      json(res, 200, { ok: true, server: url.searchParams.get("server") ?? "local", now: Date.now() });
      return;
    }

    if (url.pathname === "/api/map/players" && req.method === "GET") {
      const account = auth(req);
      if (!account) { json(res, 401, { reason: "login required" }); return; }
      const spots = [];
      for (const [, room] of rooms) {
        for (const [, player] of room) {
          if (player.hidden || player.tg) continue;
          if (player.char?.user === account.username) continue;
          const pos = player.lastA ?? player.state?.a ?? player.join?.a;
          const place = player.place || player.state?.place || player.join?.place || room.region;
          if (typeof place === "string" && place && Array.isArray(pos) && Number.isFinite(Number(pos[0])) && Number.isFinite(Number(pos[1]))) {
            spots.push([place, Number(pos[0]), Number(pos[1])]);
          }
        }
      }
      json(res, 200, { spots });
      return;
    }

    if ((url.pathname === "/api/test-server/ticket" || url.pathname === "/api/test-server/enter") && req.method === "POST") {
      json(res, 501, { error: "not_configured", text: "Test server is not configured on this local server." });
      return;
    }

    const spriteMatch = url.pathname.match(/^\/api\/sprites\/(\d+)(?:\/(shiny))?$/);
    if (spriteMatch && req.method === "GET") {
      const dexId = spriteMatch[1];
      const isShiny = spriteMatch[2] === "shiny";
      const cacheFile = path.join(root, "data", "sprites-cache", isShiny ? `${dexId}-shiny.bin` : `${dexId}.bin`);
      try {
        let buf = fs.existsSync(cacheFile) ? fs.readFileSync(cacheFile) : null;
        if (!buf) {
          buf = await upstreamAsset(url.pathname, cacheFile);
        }
        if (!buf) {
          json(res, 404, { error: "sprite bundle not found" });
          return;
        }
        res.writeHead(200, {
          "Content-Type": "application/octet-stream",
          "Content-Length": buf.length,
          "Cache-Control": "public, max-age=86400",
          "Cross-Origin-Resource-Policy": "same-origin",
        });
        res.end(buf);
        return;
      } catch {
        json(res, 404, { error: "sprite bundle unavailable" });
        return;
      }
    }


    if (url.pathname === "/api/party-card" && req.method === "POST") {
      const account = auth(req);
      if (!account) { json(res, 401, { reason: "login required" }); return; }
      const pngSignature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
      if (!Buffer.isBuffer(body) || body.length < 8 || !body.subarray(0, 8).equals(pngSignature)) {
        json(res, 400, { reason: "valid PNG required" });
        return;
      }
      const id = crypto.createHash("sha256").update(body).digest("hex");
      const cardsDir = path.join(dataDir, "party-cards");
      fs.mkdirSync(cardsDir, { recursive: true });
      const file = path.join(cardsDir, `${id}.png`);
      if (!fs.existsSync(file)) fs.writeFileSync(file, body);
      json(res, 200, { ok: true, id });
      return;
    }

    const partyCardMatch = url.pathname.match(/^\/api\/party-card\/([0-9a-f]{64})\.png$/);
    if (partyCardMatch && req.method === "GET") {
      const file = path.join(dataDir, "party-cards", `${partyCardMatch[1]}.png`);
      if (!fs.existsSync(file)) {
        json(res, 404, { error: "party card not found" });
        return;
      }
      const buf = fs.readFileSync(file);
      res.writeHead(200, {
        "Content-Type": "image/png",
        "Content-Length": buf.length,
        "Cache-Control": "public, max-age=31536000, immutable",
        "Cross-Origin-Resource-Policy": "same-origin",
      });
      res.end(buf);
      return;
    }

    return res.writableEnded;
  }
