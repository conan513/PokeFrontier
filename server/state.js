import fs from "node:fs";
import path from "node:path";
import { SqliteStore } from "../sqlite-store.mjs";
import { dataDir } from "./config.js";

export const sqlite = new SqliteStore(dataDir);

export function loadMap(name) {
  try {
    const sqliteValue = sqlite.get(name);
    if (sqliteValue) return new Map(Object.entries(sqliteValue));
  } catch { }
  const file = path.join(dataDir, `${name}.json`);
  if (!fs.existsSync(file)) return new Map();
  try { return new Map(Object.entries(JSON.parse(fs.readFileSync(file, "utf8")))); }
  catch { return new Map(); }
}

export function saveMap(name, map) {
  sqlite.set(name, Object.fromEntries(map));
}

export const users = loadMap("users");
export const characters = loadMap("characters");
export const deletedCharacters = loadMap("deleted-characters");
export const emailTokens = loadMap("email-tokens");
export const saves = loadMap("saves");
export const worldEdits = loadMap("world-edits");
export const rooms = new Map();
export const liftStates = new Map();
export const tokens = loadMap("tokens");
export const pendingDuels = new Map();
export const pendingPartyInvites = new Map();
export const pendingSocialInvites = new Map();
export const inflightAssets = new Map();
export const worldWarmStatus = { total: 0, cached: 0, failed: 0, done: false };
export const quests = loadMap("quests");
export const npcState = loadMap("npc-state");
export const parties = loadMap("parties");
export const battles = loadMap("battles");
export const trades = loadMap("trades");
export const friends = loadMap("friends");
export const guilds = loadMap("guilds");
export const guildInvites = loadMap("guild-invites");
export const mounts = loadMap("mounts");
export const gymState = loadMap("gym-state");
export const economy = loadMap("economy");
export const worldEvents = loadMap("world-events");
export const accountBoxes = loadMap("account-boxes");
export const accountBoxNames = loadMap("account-box-names");
export const stalls = loadMap("stalls");
export const roomPiles = loadMap("piles");
export const farmPlots = loadMap("farm");
export const playerMarks = loadMap("marks");
export const regionMarks = new Map(); // regionKey -> Map(flag -> { ms, expireAt })
export const activeDigHits = new Map(); // siteId -> { hits: number, by: string }
export const regionDigSites = new Map(); // regionKey -> Map(siteId -> { backAt: number, by: string|null })

export const cosmetics = loadMap("cosmetics");
export const cosmeticsDrafts = loadMap("cosmetics-drafts");
export const editDrafts = loadMap("edit-drafts");
export const workshopDrafts = loadMap("workshop-drafts");
export const workshopSubmissions = loadMap("workshop-submissions");
export const mapBackups = loadMap("map-backups");
export const rewardPoints = loadMap("rp");
export const reports = loadMap("reports");
export const staffBoard = loadMap("staff-board");
export const staffLog = loadMap("staff-log");
export const staffFlags = loadMap("staff-flags");
export const staffEventEntries = loadMap("staff-event-entries");
export const staffEventStock = loadMap("staff-event-stock");
export const staffPrizes = loadMap("staff-prizes");
export const staffServerCaps = loadMap("staff-server-caps");
export const letters = loadMap("letters");
export const questRewardClaims = loadMap("quest-reward-claims");
export const safetyRules = loadMap("safety");
export const userBlocks = loadMap("user-blocks");
export const charWardrobes = loadMap("char-wardrobes");
export const homeLeases = loadMap("home-leases");
export const homeLayouts = loadMap("home-layouts");
export const homeStations = loadMap("home-stations");
export const homeJobs = loadMap("home-jobs");
export const charQuests = loadMap("char-quests");

export function formatQuestList(list) {
  if (!Array.isArray(list)) return [];
  return list.map(item => {
    if (Array.isArray(item)) return item;
    const q = item.quest || "";
    const stage = item.epic && item.stage === null ? null : item.stage || "done";
    const chose = Array.isArray(item.chose) ? item.chose : Object.entries(item.chose || {});
    const parts = item.parts || item.done || [];
    const lv = item.level || item.lv || 0;
    return [q, stage, chose, parts, lv];
  });
}

export function formatQuestUnlocks(unlocks) {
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

// Keep quest state in server form; only convert it to client tuples when sending.
for (const [cId, qs] of charQuests.entries()) {
  if (qs) {
    if (Array.isArray(qs.list)) {
      qs.list = qs.list.map((entry) => Array.isArray(entry) ? ({
        quest: String(entry[0] ?? ""),
        stage: String(entry[1] ?? ""),
        chose: entry[2] ?? [],
        done: Array.isArray(entry[3]) ? entry[3] : [],
        level: Number(entry[4] ?? 0),
      }) : entry);
    }
    if (Array.isArray(qs.unlocks)) {
      qs.unlocks = qs.unlocks.map((entry) => Array.isArray(entry) ? entry.map(String).join(".") : entry);
    }
  }
}
saveMap("char-quests", charQuests);

export const charFactions = loadMap("char-factions");
export const daycareState = loadMap("daycare-state");
export const maskKits = loadMap("mask-kits");
export const snagState = loadMap("snag-state");
export const activeTrades = new Map();
export const mutedUsers = new Map();
export const loginAttempts = new Map();
export const accountCreationAttempts = new Map();
export const activeNpcLocks = new Map();

export let itemSaleData = {};
try {
  const itemSaleFile = path.join(dataDir, "item-sale.json");
  if (fs.existsSync(itemSaleFile)) {
    itemSaleData = JSON.parse(fs.readFileSync(itemSaleFile, "utf8"));
  }
  const namesBundleFile = new URL("../assets/names.js", import.meta.url);
  if (fs.existsSync(namesBundleFile)) {
    const namesSrc = fs.readFileSync(namesBundleFile, "utf8");
    const itemDataMarker = "items:JSON.parse(`";
    const itemDataStart = namesSrc.indexOf(itemDataMarker);
    let liveItems;
    if (itemDataStart >= 0) {
      const jsonStart = itemDataStart + itemDataMarker.length;
      const jsonEnd = namesSrc.indexOf("`)", jsonStart);
      if (jsonEnd > jsonStart) liveItems = JSON.parse(namesSrc.slice(jsonStart, jsonEnd));
    } else {
      const itemsEnd = namesSrc.indexOf(".items,ace=");
      const itemsStart = itemsEnd > 0 ? namesSrc.lastIndexOf("JSON.parse(`", itemsEnd) : -1;
      if (itemsStart >= 0 && itemsEnd > itemsStart + 15) {
        liveItems = JSON.parse(namesSrc.slice(itemsStart + 12, itemsEnd - 3));
      }
    }
    if (liveItems && typeof liveItems === "object") {
      for (const [itemId, def] of Object.entries(liveItems)) {
        if (!def || typeof def !== "object") continue;
        const prev = itemSaleData[itemId] && typeof itemSaleData[itemId] === "object" ? itemSaleData[itemId] : {};
        itemSaleData[itemId] = {
          ...prev,
          pocket: def.pocket ?? prev.pocket,
          bag: def.bag ?? prev.bag,
          ...(typeof def.price === "number" ? { price: def.price } : {}),
        };
      }
    }
  }
} catch { }

export let gameCornerData = {};
try {
  const gcFile = path.join(dataDir, "gamecorner-prizes.json");
  if (fs.existsSync(gcFile)) {
    gameCornerData = JSON.parse(fs.readFileSync(gcFile, "utf8"));
  }
} catch { }

export let wardrobeData = {};
try {
  const wFile = path.join(dataDir, "wardrobe.json");
  if (fs.existsSync(wFile)) {
    wardrobeData = JSON.parse(fs.readFileSync(wFile, "utf8"));
  }
} catch { }

export const activeDuels = new Map();
export const matchmakingQueue = new Map();
export const sbases = loadMap("sbases");
export const plazaState = loadMap("plaza-state");
export const tales = loadMap("tales");
export const boards = loadMap("boards");
export const harvestDrives = loadMap("harvest-drives");
export const tourneys = loadMap("tourneys");
export const mailQueue = loadMap("mail-queue");
export const activeParties = new Map();
export const regionWeather = new Map();
export const weatherFamilies = new Map([
  ["clear", 0],
  ["cloud", 1],
  ["fog", 2],
  ["rain", 3],
  ["sun", 4],
  ["sand", 5],
  ["ash", 6],
  ["snow", 7],
]);

export const battleMoves = new Map([
  ["Cosmic Power", { power: 0, category: "status" }],
  ["AncientPower", { power: 60, category: "special" }],
  ["Psybeam", { power: 65, category: "special" }],
  ["Tackle", { power: 40, category: "physical" }],
  ["Confusion", { power: 50, category: "special" }],
]);
