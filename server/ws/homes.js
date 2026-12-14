import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import crypto from "node:crypto";
import { WebSocket } from "ws";
import { root, GAME_DAY_MS } from "../config.js";
import {
  saves, homeLeases, homeLayouts, homeStations, homeJobs,
  rooms, sqlite, saveMap, mailQueue,
} from "../state.js";
import { hasBlockedUser } from "../utils.js";

const LUXURY_MULT = 1.4;
const HOME_CAP = 3;
const BERRY_GROW_MS = 21_600_000;
const BENCH_CRAFT_MS = 10_800_000;
const RIG_RATE_PER_HOUR = 36_000_000 / (7 * GAME_DAY_MS);

const APRICORN_TO_BALL = {
  redApricorn: "levelBall",
  blueApricorn: "lureBall",
  yellowApricorn: "moonBall",
  greenApricorn: "friendBall",
  pinkApricorn: "loveBall",
  whiteApricorn: "fastBall",
  blackApricorn: "heavyBall",
};

const DEFAULT_TIERS = {
  cottage: { label: "Cottage", fee: 8000, rent: 120 },
  house: { label: "House", fee: 20000, rent: 300 },
  flat: { label: "Flat", fee: 4000, rent: 80 },
  penthouse: { label: "Penthouse", fee: 10000, rent: 200 },
};

let catalogCache = null;

function extractObjectLiteral(src, startOffset) {
  let depth = 0;
  let inStr = null;
  let i = startOffset;
  for (; i < src.length; i++) {
    const c = src[i];
    if (inStr) {
      if (c === "\\") { i++; continue; }
      if (c === inStr) inStr = null;
      continue;
    }
    if (c === "`" || c === "\"" || c === "'") { inStr = c; continue; }
    if (c === "{") depth++;
    else if (c === "}") { depth--; if (depth === 0) break; }
  }
  return src.slice(startOffset, i + 1);
}

function unitTier(unit, totalUnits) {
  const floor = Math.floor((unit - 1) / 4) + 1;
  const topFloor = Math.floor((totalUnits - 1) / 4) + 1;
  return totalUnits > 4 && floor === topFloor ? "penthouse" : "flat";
}

function unitRoomNumber(unit) {
  return (Math.floor((unit - 1) / 4) + 2) * 100 + ((unit - 1) % 4) + 1;
}

/** Load and cache the player homes catalog and room lookup table from `assets/data.js`. */
export function getHomeCatalog() {
  if (catalogCache) return catalogCache;
  const tiers = { ...DEFAULT_TIERS };
  const districts = new Map();
  const homes = new Map();
  const towers = new Map();
  const byRoom = new Map();

  try {
    const file = path.join(root, "assets", "data.js");
    if (fs.existsSync(file)) {
      const src = fs.readFileSync(file, "utf8");
      const marker = src.indexOf('={"//":"Player homes');
      if (marker >= 0) {
        const objSrc = extractObjectLiteral(src, marker + 1);
        const raw = vm.runInNewContext(`(${objSrc})`, Object.create(null), { timeout: 300 });
        if (raw?.tiers && typeof raw.tiers === "object") Object.assign(tiers, raw.tiers);
        for (const d of raw?.districts ?? []) {
          if (typeof d?.id === "string" && d.base > 0) districts.set(d.id, d);
        }
        for (const h of raw?.homes ?? []) {
          if (typeof h?.id !== "string" || typeof h?.world !== "string" || !Number.isInteger(h.house)) continue;
          homes.set(h.id, h);
          byRoom.set(`room:${h.world}:${h.house}:0`, h.id);
        }
        for (const t of raw?.towers ?? []) {
          if (typeof t?.id !== "string" || typeof t?.world !== "string" || !Number.isInteger(t.house) || !Number.isInteger(t.units)) continue;
          towers.set(t.id, t);
          for (let unit = 1; unit <= t.units; unit++) {
            const homeId = `${t.id}.${unit}`;
            const homeDef = {
              id: homeId,
              world: t.world,
              house: t.house,
              unit,
              district: t.district,
              tier: unitTier(unit, t.units),
              name: `${t.name}, Room ${unitRoomNumber(unit)}`,
              tower: t.id,
            };
            homes.set(homeId, homeDef);
            byRoom.set(`room:${t.world}:${t.house}:${100 + unit}`, homeId);
            byRoom.set(`room:${t.world}:${t.house}:${500 + unit}`, homeId);
          }
        }
      }
    }
  } catch {
    // Fall back to empty catalog if client bundle is missing
  }

  catalogCache = { tiers, districts, homes, towers, byRoom };
  return catalogCache;
}

function homeMul(catalog, homeDef) {
  const district = catalog.districts.get(homeDef.district);
  const tower = homeDef.tower ? catalog.towers.get(homeDef.tower) : null;
  const luxury = Boolean(district?.luxury || tower?.luxury);
  return (district?.base ?? 1) * (luxury ? LUXURY_MULT : 1);
}

export function homeRentAndFee(homeId) {
  const catalog = getHomeCatalog();
  const homeDef = catalog.homes.get(homeId);
  if (!homeDef) return null;
  const tierDef = catalog.tiers[homeDef.tier] ?? catalog.tiers.house;
  const mul = homeMul(catalog, homeDef);
  return {
    homeDef,
    rent: Math.max(1, Math.round(tierDef.rent * mul)),
    fee: Math.max(1, Math.round(tierDef.fee * mul)),
  };
}

/** Resolve a `room:<world>:<house>:<floor>` region key to its home ID, if any. */
export function resolveHomeIdForRoom(placeKey) {
  if (typeof placeKey !== "string" || !placeKey.startsWith("room:")) return null;
  const catalog = getHomeCatalog();
  return catalog.byRoom.get(placeKey) ?? null;
}

export function normalizeStations(raw, homeId = "") {
  const s = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  const plots = Array.isArray(s.plots) ? s.plots.slice() : [null, null, null, null];
  while (plots.length < 4) plots.push(null);
  const jobRows = homeId
    ? [...homeJobs.values()]
      .filter((job) => job.home === homeId)
      .map((job) => ({
        id: job.id,
        by: job.byName || "Trainer",
        national: job.national,
        ...(job.nick ? { nick: job.nick } : {}),
        stat: job.stat,
        since: job.since,
        due: job.due,
      }))
    : [];
  return {
    rig: Array.isArray(s.rig) ? s.rig : [],
    plots,
    bench: Array.isArray(s.bench) ? s.bench : [],
    stands: Array.isArray(s.stands) ? s.stands : [],
    shelf: Array.isArray(s.shelf) ? s.shelf : [],
    ...(Number.isSafeInteger(s.till) && s.till > 0 ? { till: s.till } : {}),
    ...(Number.isSafeInteger(s.offer) && s.offer > 0 ? { offer: s.offer } : {}),
    ...(jobRows.length ? { jobs: jobRows } : {}),
  };
}

export function homeLeaseForClient(homeId, lease) {
  return {
    home: homeId,
    district: lease.district || "kanto",
    rent: lease.rent || 100,
    fund: Number.isSafeInteger(lease.fund) ? lease.fund : 0,
    access: ["open", "friends", "locked"].includes(lease.access) ? lease.access : "open",
    guests: Array.isArray(lease.guests) ? lease.guests : [],
  };
}

export function buildHomeDoorsList() {
  const list = [];
  for (const [homeId, lease] of homeLeases) {
    list.push([homeId, lease.name || lease.charName || "Trainer Home", lease.access || "open"]);
  }
  return list;
}

export function buildHomeMarketPacket() {
  const catalog = getHomeCatalog();
  const rates = catalog.districts.size
    ? [...catalog.districts.keys()].map((id) => [id, 1000])
    : [["kanto", 1000], ["johto", 1000], ["hoenn", 1200], ["sinnoh", 1200]];
  return { t: "home", op: "market", rates, cap: HOME_CAP };
}

export function buildHomeMineLeases(charId) {
  const leases = [];
  for (const [homeId, lease] of homeLeases) {
    if (lease.charId === charId) leases.push(homeLeaseForClient(homeId, lease));
  }
  return leases;
}

export function sendHomeMine(ws, charId) {
  if (ws?.readyState !== WebSocket.OPEN) return;
  ws.send(JSON.stringify({ t: "home", op: "mine", leases: buildHomeMineLeases(charId) }));
}

export function sendHomeJobs(ws, charId) {
  if (ws?.readyState !== WebSocket.OPEN) return;
  const list = [...homeJobs.values()].filter((job) => job.charId === charId);
  ws.send(JSON.stringify({ t: "home", op: "jobs", list }));
}

/** Send home layout & station state to a player entering a home room. */
export function sendRoomHomeState(ws, placeKey) {
  if (ws?.readyState !== WebSocket.OPEN) return;
  const homeId = resolveHomeIdForRoom(placeKey);
  if (!homeId) return;
  const layout = homeLayouts.get(homeId) || [];
  const stations = normalizeStations(homeStations.get(homeId), homeId);
  ws.send(JSON.stringify({ t: "home", op: "layout", home: homeId, layout }));
  ws.send(JSON.stringify({ t: "home", op: "stations", home: homeId, s: stations }));
}

function broadcastHomeDoorsAll() {
  const packet = JSON.stringify({ t: "home", op: "doors", list: buildHomeDoorsList() });
  for (const r of rooms.values()) {
    for (const player of r.values()) {
      if (player.ws?.readyState === WebSocket.OPEN) player.ws.send(packet);
    }
  }
}

function broadcastHomeDoorUpdate(homeId, lease) {
  const packet = JSON.stringify(
    lease
      ? { t: "home", op: "door", home: homeId, name: lease.name || lease.charName || "Trainer Home", access: lease.access || "open" }
      : { t: "home", op: "door", home: homeId },
  );
  for (const r of rooms.values()) {
    for (const player of r.values()) {
      if (player.ws?.readyState === WebSocket.OPEN) player.ws.send(packet);
    }
  }
}

function broadcastHomeRoomPacket(homeId, payload, extraWs = null) {
  const packet = JSON.stringify(payload);
  const sent = new Set();
  const sendOne = (sock) => {
    if (sock?.readyState === WebSocket.OPEN && !sent.has(sock)) {
      sent.add(sock);
      sock.send(packet);
    }
  };
  for (const [roomKey, r] of rooms) {
    const regionPart = r.region || roomKey.replace(/:(?:ev:[^:]+|\d+)$/, "");
    if (resolveHomeIdForRoom(regionPart) === homeId) {
      for (const player of r.values()) sendOne(player.ws);
      continue;
    }
    for (const player of r.values()) {
      if (resolveHomeIdForRoom(player.place) === homeId) sendOne(player.ws);
    }
  }
  sendOne(extraWs);
}

function commitHomeChanges(nextSaves, nextLeases) {
  sqlite.db.transaction(() => {
    sqlite.set("saves", Object.fromEntries(nextSaves));
    sqlite.set("home-leases", Object.fromEntries(nextLeases));
  })();
  saves.clear();
  for (const [key, save] of nextSaves) saves.set(key, save);
  homeLeases.clear();
  for (const [key, lease] of nextLeases) homeLeases.set(key, lease);
}

function commitHomeJobChanges(nextSaves, nextJobs) {
  sqlite.db.transaction(() => {
    sqlite.set("saves", Object.fromEntries(nextSaves));
    sqlite.set("home-jobs", Object.fromEntries(nextJobs));
  })();
  saves.clear();
  for (const [key, save] of nextSaves) saves.set(key, save);
  homeJobs.clear();
  for (const [key, job] of nextJobs) homeJobs.set(key, job);
}

export function trainingValue(job, now) {
  const duration = Math.max(1, job.due - job.since);
  const progress = Math.max(0, Math.min(1, (now - job.since) / duration));
  return Math.min(10, job.trainStart + (10 - job.trainStart) * progress);
}

export function trainingCost(job, now) {
  const days = Math.min(job.days, Math.max(0, Math.ceil((now - job.since) / GAME_DAY_MS)));
  return days * job.price;
}

export function homeTrainingValues(mon) {
  if (mon.train !== undefined && (!Array.isArray(mon.train) || mon.train.length > 6)) return null;
  const values = Array.from({ length: 6 }, (_, index) => {
    const value = Array.isArray(mon.train) ? mon.train[index] : undefined;
    if (value === undefined) return 0;
    if (typeof value !== "number" || !Number.isFinite(value)) return null;
    return Math.max(0, Math.min(10, value));
  });
  return values.some((value) => value === null) ? null : values;
}

function sendNo(ws, text) {
  if (ws?.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify({ t: "home", op: "no", text }));
  }
}

function readSaveForEdit(charId, rev) {
  const key = `${charId}:MAIN`;
  const save = saves.get(key);
  if (!save?.data || !Number.isSafeInteger(rev) || save.rev !== rev) return null;
  return { key, save, data: structuredClone(save.data) };
}

function bagStorage(data) {
  if (data.bag && typeof data.bag === "object" && !Array.isArray(data.bag)) return data.bag;
  if (data.items && typeof data.items === "object" && !Array.isArray(data.items)) return data.items;
  data.bag = {};
  return data.bag;
}

function getItemCount(data, item) {
  if (data.bag && typeof data.bag === "object" && data.bag[item] !== undefined) return Number(data.bag[item] ?? 0);
  if (data.items && typeof data.items === "object" && data.items[item] !== undefined) return Number(data.items[item] ?? 0);
  return 0;
}

function adjustItemCount(data, item, delta) {
  const store = (data.bag && typeof data.bag === "object" && data.bag[item] !== undefined)
    ? data.bag
    : ((data.items && typeof data.items === "object" && data.items[item] !== undefined) ? data.items : bagStorage(data));
  const next = Number(store[item] ?? 0) + delta;
  if (next > 0) store[item] = next;
  else delete store[item];
}

function findMonInData(data, ref) {
  if (!ref || !["party", "box"].includes(ref.from) || !Number.isSafeInteger(ref.i) || ref.i < 0) return null;
  const field = ref.from === "party" ? "party" : "box";
  const list = Array.isArray(data[field]) ? data[field] : [];
  let idx = ref.i;
  if (typeof ref.uid === "string" && list[idx]?.uid !== ref.uid) {
    idx = list.findIndex((m) => m?.uid === ref.uid);
  }
  const mon = idx >= 0 ? list[idx] : null;
  if (!mon || mon.egg !== undefined) return null;
  if (ref.national !== undefined && mon.national !== ref.national) return null;
  if (field === "party" && list.length <= 1) return null;
  return { field, list, idx, mon };
}

function addMonToData(data, mon) {
  data.party = Array.isArray(data.party) ? data.party : [];
  data.box = Array.isArray(data.box) ? data.box : [];
  if (data.party.length < 6) data.party.push(mon);
  else data.box.push(mon);
}

function commitSaveAndStation(key, save, data, homeId, station) {
  const rev = save.rev + 1;
  const nextSaves = new Map(saves);
  nextSaves.set(key, { ...save, data, rev, savedAt: Date.now() });
  const nextStations = new Map(homeStations);
  nextStations.set(homeId, station);
  sqlite.db.transaction(() => {
    sqlite.set("saves", Object.fromEntries(nextSaves));
    sqlite.set("home-stations", Object.fromEntries(nextStations));
  })();
  saves.clear();
  for (const [k, v] of nextSaves) saves.set(k, v);
  homeStations.clear();
  for (const [k, v] of nextStations) homeStations.set(k, v);
  return rev;
}

function handleHomeStationAction(ctx, message) {
  const { ws, char, charId } = ctx;
  const homeId = String(message.home || resolveHomeIdForRoom(ctx.currentRegion) || resolveHomeIdForRoom(ctx.room?.get(ctx.id)?.place) || "");
  const lease = homeLeases.get(homeId);
  if (!homeId || !lease) {
    sendNo(ws, "That home could not be found.");
    return;
  }

  const isOwner = lease.charId === charId;
  const act = String(message.act || "");
  const station = normalizeStations(homeStations.get(homeId), homeId);
  const now = Date.now();

  if (act === "till") {
    if (!isOwner) { sendNo(ws, "You do not own that home."); return; }
    const saved = readSaveForEdit(charId, message.rev);
    if (!saved) { sendNo(ws, "Your saved game changed. Please reconnect and try again."); return; }
    const amount = Number(station.till ?? 0);
    if (!Number.isSafeInteger(amount) || amount <= 0) { sendNo(ws, "There is no money waiting in the till."); return; }
    saved.data.progress = saved.data.progress && typeof saved.data.progress === "object" ? saved.data.progress : {};
    saved.data.progress.money = Number(saved.data.progress.money ?? 0) + amount;
    delete station.till;
    const rev = commitSaveAndStation(saved.key, saved.save, saved.data, homeId, station);
    ws.send(JSON.stringify({ t: "settled", id: `home-till:${crypto.randomBytes(6).toString("hex")}`, why: "home sales", delta: { money: amount }, rev, quiet: true }));
    broadcastHomeRoomPacket(homeId, { t: "home", op: "stations", home: homeId, s: normalizeStations(station, homeId) });
    return;
  }

  if (act === "plant") {
    if (!isOwner) { sendNo(ws, "You do not own that home."); return; }
    const saved = readSaveForEdit(charId, message.rev);
    if (!saved) { sendNo(ws, "Your saved game changed. Please reconnect and try again."); return; }
    const idx = Number(message.i);
    const berry = String(message.berry || "");
    if (!Number.isInteger(idx) || idx < 0 || idx >= 32 || !berry.endsWith("Berry") && berry !== "enigmaBerry") {
      sendNo(ws, "Invalid planter slot or berry.");
      return;
    }
    while (station.plots.length <= idx) station.plots.push(null);
    if (station.plots[idx]) { sendNo(ws, "That plot already has a berry growing."); return; }
    if (getItemCount(saved.data, berry) < 1) { sendNo(ws, "You do not have that berry in your bag."); return; }
    adjustItemCount(saved.data, berry, -1);
    station.plots[idx] = [berry, now];
    const rev = commitSaveAndStation(saved.key, saved.save, saved.data, homeId, station);
    ws.send(JSON.stringify({ t: "settled", id: `home-plant:${crypto.randomBytes(6).toString("hex")}`, why: "home planter", delta: { items: { [berry]: -1 } }, rev, quiet: true }));
    broadcastHomeRoomPacket(homeId, { t: "home", op: "stations", home: homeId, s: normalizeStations(station, homeId) });
    return;
  }

  if (act === "harvest") {
    if (!isOwner) { sendNo(ws, "You do not own that home."); return; }
    const saved = readSaveForEdit(charId, message.rev);
    if (!saved) { sendNo(ws, "Your saved game changed. Please reconnect and try again."); return; }
    const idx = Number(message.i);
    const plot = Number.isInteger(idx) && idx >= 0 ? station.plots[idx] : null;
    if (!Array.isArray(plot) || typeof plot[0] !== "string" || typeof plot[1] !== "number") {
      sendNo(ws, "Nothing is planted in that plot.");
      return;
    }
    if (now < plot[1] + BERRY_GROW_MS) {
      sendNo(ws, "That berry is not ripe yet.");
      return;
    }
    const berry = plot[0];
    const qty = 2 + Math.floor(Math.random() * 3);
    adjustItemCount(saved.data, berry, qty);
    station.plots[idx] = null;
    const rev = commitSaveAndStation(saved.key, saved.save, saved.data, homeId, station);
    ws.send(JSON.stringify({ t: "settled", id: `home-harvest:${crypto.randomBytes(6).toString("hex")}`, why: "home harvest", delta: { items: { [berry]: qty } }, rev, quiet: true }));
    broadcastHomeRoomPacket(homeId, { t: "home", op: "stations", home: homeId, s: normalizeStations(station, homeId) });
    return;
  }

  if (act === "craft") {
    if (!isOwner) { sendNo(ws, "You do not own that home."); return; }
    const saved = readSaveForEdit(charId, message.rev);
    if (!saved) { sendNo(ws, "Your saved game changed. Please reconnect and try again."); return; }
    const apricorn = String(message.item || "");
    const ball = APRICORN_TO_BALL[apricorn];
    const n = message.n === undefined ? 1 : Number(message.n);
    if (!ball || !Number.isInteger(n) || n < 1 || n > 24 || station.bench.length + n > 24) {
      sendNo(ws, "Invalid apricorn or workbench is full.");
      return;
    }
    if (getItemCount(saved.data, apricorn) < n) { sendNo(ws, "You do not have enough apricorns."); return; }
    adjustItemCount(saved.data, apricorn, -n);
    let cursor = station.bench.length ? Math.max(now, Number(station.bench.at(-1)?.[1] ?? now)) : now;
    for (let k = 0; k < n; k++) {
      cursor += BENCH_CRAFT_MS;
      station.bench.push([ball, cursor]);
    }
    const rev = commitSaveAndStation(saved.key, saved.save, saved.data, homeId, station);
    ws.send(JSON.stringify({ t: "settled", id: `home-craft:${crypto.randomBytes(6).toString("hex")}`, why: "home workbench", delta: { items: { [apricorn]: -n } }, rev, quiet: true }));
    broadcastHomeRoomPacket(homeId, { t: "home", op: "stations", home: homeId, s: normalizeStations(station, homeId) });
    return;
  }

  if (act === "collect") {
    if (!isOwner) { sendNo(ws, "You do not own that home."); return; }
    const saved = readSaveForEdit(charId, message.rev);
    if (!saved) { sendNo(ws, "Your saved game changed. Please reconnect and try again."); return; }
    const ready = [];
    const pending = [];
    for (const entry of station.bench) {
      if (Array.isArray(entry) && typeof entry[0] === "string" && Number(entry[1]) <= now) ready.push(entry[0]);
      else pending.push(entry);
    }
    if (!ready.length) { sendNo(ws, "Nothing is ready to collect yet."); return; }
    const itemsDelta = {};
    for (const ball of ready) {
      itemsDelta[ball] = (itemsDelta[ball] ?? 0) + 1;
      adjustItemCount(saved.data, ball, 1);
    }
    station.bench = pending;
    const rev = commitSaveAndStation(saved.key, saved.save, saved.data, homeId, station);
    ws.send(JSON.stringify({ t: "settled", id: `home-collect:${crypto.randomBytes(6).toString("hex")}`, why: "home workbench", delta: { items: itemsDelta }, rev, quiet: true }));
    broadcastHomeRoomPacket(homeId, { t: "home", op: "stations", home: homeId, s: normalizeStations(station, homeId) });
    return;
  }

  if (act === "train") {
    if (!isOwner) { sendNo(ws, "You do not own that home."); return; }
    const saved = readSaveForEdit(charId, message.rev);
    if (!saved) { sendNo(ws, "Your saved game changed. Please reconnect and try again."); return; }
    const stat = Number(message.stat);
    if (!Number.isInteger(stat) || stat < 0 || stat > 5 || station.rig.length >= 12) {
      sendNo(ws, "That training equipment cannot accept another Pokémon right now.");
      return;
    }
    const found = findMonInData(saved.data, message.mon);
    if (!found) { sendNo(ws, "That Pokémon is no longer available to train."); return; }
    const train = homeTrainingValues(found.mon);
    if (!train || train[stat] >= 10 || train.reduce((a, b) => a + b, 0) >= 20) {
      sendNo(ws, "That stat is already fully trained.");
      return;
    }
    const [mon] = found.list.splice(found.idx, 1);
    station.rig.push({
      uid: mon.uid,
      national: mon.national,
      level: mon.level,
      ...(mon.exp !== undefined ? { exp: mon.exp } : {}),
      ...(typeof mon.nick === "string" ? { nick: mon.nick } : {}),
      ...(mon.shiny ? { shiny: true } : {}),
      ...(mon.crystal ? { crystal: true } : {}),
      stat,
      room: Math.min(10 - train[stat], 20 - train.reduce((a, b) => a + b, 0)),
      mul: 1,
      since: now,
      mon,
    });
    const rev = commitSaveAndStation(saved.key, saved.save, saved.data, homeId, station);
    ws.send(JSON.stringify({
      t: "settled",
      id: `home-train:${crypto.randomBytes(6).toString("hex")}`,
      why: "home training",
      delta: { take: [{ from: found.field, i: found.idx, ...(mon.uid ? { uid: mon.uid } : {}) }] },
      rev,
      quiet: true,
    }));
    broadcastHomeRoomPacket(homeId, { t: "home", op: "stations", home: homeId, s: normalizeStations(station, homeId) });
    return;
  }

  if (act === "untrain") {
    if (!isOwner) { sendNo(ws, "You do not own that home."); return; }
    const saved = readSaveForEdit(charId, message.rev);
    if (!saved) { sendNo(ws, "Your saved game changed. Please reconnect and try again."); return; }
    let idx = Number(message.i);
    if (typeof message.uid === "string" && station.rig[idx]?.uid !== message.uid) {
      idx = station.rig.findIndex((r) => r?.uid === message.uid);
    }
    if (!Number.isInteger(idx) || idx < 0 || idx >= station.rig.length) {
      sendNo(ws, "That Pokémon was not found on the training equipment.");
      return;
    }
    const entry = station.rig.splice(idx, 1)[0];
    const mon = structuredClone(entry.mon);
    const train = homeTrainingValues(mon) ?? [0, 0, 0, 0, 0, 0];
    const elapsedHours = Math.max(0, (now - Number(entry.since || now)) / 3_600_000);
    const gainedTrain = Math.min(entry.room ?? 10, elapsedHours * RIG_RATE_PER_HOUR * (entry.mul ?? 1));
    train[entry.stat] = Math.min(10, (train[entry.stat] ?? 0) + gainedTrain);
    mon.train = train;
    addMonToData(saved.data, mon);
    const rev = commitSaveAndStation(saved.key, saved.save, saved.data, homeId, station);
    ws.send(JSON.stringify({
      t: "settled",
      id: `home-untrain:${crypto.randomBytes(6).toString("hex")}`,
      why: "home training returned",
      delta: { give: [mon] },
      rev,
      quiet: true,
    }));
    broadcastHomeRoomPacket(homeId, { t: "home", op: "stations", home: homeId, s: normalizeStations(station, homeId) });
    return;
  }

  if (act === "show") {
    if (!isOwner) { sendNo(ws, "You do not own that home."); return; }
    const saved = readSaveForEdit(charId, message.rev);
    if (!saved) { sendNo(ws, "Your saved game changed. Please reconnect and try again."); return; }
    if (station.stands.length >= 12) { sendNo(ws, "Your display stands are full."); return; }
    const found = findMonInData(saved.data, message.mon);
    if (!found) { sendNo(ws, "That Pokémon is no longer available."); return; }
    const [mon] = found.list.splice(found.idx, 1);
    station.stands.push({ mon });
    const rev = commitSaveAndStation(saved.key, saved.save, saved.data, homeId, station);
    ws.send(JSON.stringify({
      t: "settled",
      id: `home-show:${crypto.randomBytes(6).toString("hex")}`,
      why: "home display",
      delta: { take: [{ from: found.field, i: found.idx, ...(mon.uid ? { uid: mon.uid } : {}) }] },
      rev,
      quiet: true,
    }));
    broadcastHomeRoomPacket(homeId, { t: "home", op: "stations", home: homeId, s: normalizeStations(station, homeId) });
    return;
  }

  if (act === "unshow") {
    if (!isOwner) { sendNo(ws, "You do not own that home."); return; }
    const saved = readSaveForEdit(charId, message.rev);
    if (!saved) { sendNo(ws, "Your saved game changed. Please reconnect and try again."); return; }
    let idx = Number(message.i);
    if (typeof message.uid === "string" && station.stands[idx]?.mon?.uid !== message.uid) {
      idx = station.stands.findIndex((s) => s?.mon?.uid === message.uid);
    }
    if (!Number.isInteger(idx) || idx < 0 || idx >= station.stands.length) {
      sendNo(ws, "That display stand is already empty.");
      return;
    }
    const [{ mon }] = station.stands.splice(idx, 1);
    addMonToData(saved.data, mon);
    const rev = commitSaveAndStation(saved.key, saved.save, saved.data, homeId, station);
    ws.send(JSON.stringify({
      t: "settled",
      id: `home-unshow:${crypto.randomBytes(6).toString("hex")}`,
      why: "home display",
      delta: { give: [mon] },
      rev,
      quiet: true,
    }));
    broadcastHomeRoomPacket(homeId, { t: "home", op: "stations", home: homeId, s: normalizeStations(station, homeId) });
    return;
  }

  if (act === "price") {
    if (!isOwner) { sendNo(ws, "You do not own that home."); return; }
    let idx = Number(message.i);
    if (typeof message.uid === "string" && station.stands[idx]?.mon?.uid !== message.uid) {
      idx = station.stands.findIndex((s) => s?.mon?.uid === message.uid);
    }
    if (!Number.isInteger(idx) || idx < 0 || idx >= station.stands.length) {
      sendNo(ws, "That display stand is empty.");
      return;
    }
    if (message.price === undefined || message.price === null) {
      delete station.stands[idx].price;
    } else {
      const price = Number(message.price);
      if (!Number.isSafeInteger(price) || price < 1 || price > 999_999) {
        sendNo(ws, "Enter a price from 1 to 999,999.");
        return;
      }
      station.stands[idx].price = price;
    }
    homeStations.set(homeId, station);
    saveMap("home-stations", homeStations);
    broadcastHomeRoomPacket(homeId, { t: "home", op: "stations", home: homeId, s: normalizeStations(station, homeId) });
    return;
  }

  if (act === "buy") {
    if (isOwner) { sendNo(ws, "You already own that Pokémon."); return; }
    const saved = readSaveForEdit(charId, message.rev);
    if (!saved) { sendNo(ws, "Your saved game changed. Please reconnect and try again."); return; }
    let idx = Number(message.i);
    if (typeof message.uid === "string" && station.stands[idx]?.mon?.uid !== message.uid) {
      idx = station.stands.findIndex((s) => s?.mon?.uid === message.uid);
    }
    const stand = Number.isInteger(idx) && idx >= 0 ? station.stands[idx] : null;
    if (!stand || !Number.isSafeInteger(stand.price) || stand.price <= 0 || stand.price !== Number(message.price)) {
      sendNo(ws, "That Pokémon is no longer for sale at that price.");
      return;
    }
    const money = Number(saved.data.progress?.money ?? 0);
    if (money < stand.price) { sendNo(ws, "Not enough money."); return; }
    saved.data.progress = saved.data.progress && typeof saved.data.progress === "object" ? saved.data.progress : {};
    saved.data.progress.money = money - stand.price;
    const [{ mon, price }] = station.stands.splice(idx, 1);
    station.till = (Number(station.till) || 0) + price;
    addMonToData(saved.data, mon);
    const rev = commitSaveAndStation(saved.key, saved.save, saved.data, homeId, station);
    ws.send(JSON.stringify({
      t: "settled",
      id: `home-standbuy:${crypto.randomBytes(6).toString("hex")}`,
      why: `bought from ${lease.charName || "Trainer"}`,
      delta: { money: -price, give: [mon] },
      rev,
      quiet: false,
    }));
    broadcastHomeRoomPacket(homeId, { t: "home", op: "stations", home: homeId, s: normalizeStations(station, homeId) });
    return;
  }

  if (act === "stock") {
    if (!isOwner) { sendNo(ws, "You do not own that home."); return; }
    const saved = readSaveForEdit(charId, message.rev);
    if (!saved) { sendNo(ws, "Your saved game changed. Please reconnect and try again."); return; }
    const item = String(message.item || "");
    const qty = Number(message.n);
    const price = Number(message.price);
    if (!item || !Number.isInteger(qty) || qty < 1 || !Number.isSafeInteger(price) || price < 1 || price > 999_999) {
      sendNo(ws, "Invalid item, quantity, or price.");
      return;
    }
    if (station.shelf.length >= 24) { sendNo(ws, "Your shop shelves are full."); return; }
    if (getItemCount(saved.data, item) < qty) { sendNo(ws, "You do not have enough of that item."); return; }
    adjustItemCount(saved.data, item, -qty);
    station.shelf.push([item, qty, price]);
    const rev = commitSaveAndStation(saved.key, saved.save, saved.data, homeId, station);
    ws.send(JSON.stringify({
      t: "settled",
      id: `home-stock:${crypto.randomBytes(6).toString("hex")}`,
      why: "home shelf",
      delta: { items: { [item]: -qty } },
      rev,
      quiet: true,
    }));
    broadcastHomeRoomPacket(homeId, { t: "home", op: "stations", home: homeId, s: normalizeStations(station, homeId) });
    return;
  }

  if (act === "unstock") {
    if (!isOwner) { sendNo(ws, "You do not own that home."); return; }
    const saved = readSaveForEdit(charId, message.rev);
    if (!saved) { sendNo(ws, "Your saved game changed. Please reconnect and try again."); return; }
    const idx = Number(message.i);
    const lot = Number.isInteger(idx) && idx >= 0 ? station.shelf[idx] : null;
    if (!lot || lot[0] !== message.item) { sendNo(ws, "That shelf lot is no longer there."); return; }
    const [item, qty] = station.shelf.splice(idx, 1)[0];
    adjustItemCount(saved.data, item, qty);
    const rev = commitSaveAndStation(saved.key, saved.save, saved.data, homeId, station);
    ws.send(JSON.stringify({
      t: "settled",
      id: `home-unstock:${crypto.randomBytes(6).toString("hex")}`,
      why: "home shelf",
      delta: { items: { [item]: qty } },
      rev,
      quiet: true,
    }));
    broadcastHomeRoomPacket(homeId, { t: "home", op: "stations", home: homeId, s: normalizeStations(station, homeId) });
    return;
  }

  if (act === "buyitem") {
    if (isOwner) { sendNo(ws, "Use Take back on your own shelves."); return; }
    const saved = readSaveForEdit(charId, message.rev);
    if (!saved) { sendNo(ws, "Your saved game changed. Please reconnect and try again."); return; }
    const idx = Number(message.i);
    const qty = Number(message.n);
    const lot = Number.isInteger(idx) && idx >= 0 ? station.shelf[idx] : null;
    if (!lot || lot[0] !== message.item || lot[2] !== Number(message.price) || !Number.isInteger(qty) || qty < 1 || qty > lot[1]) {
      sendNo(ws, "That item is no longer on the shelf at that price.");
      return;
    }
    const total = qty * lot[2];
    const money = Number(saved.data.progress?.money ?? 0);
    if (money < total) { sendNo(ws, "Not enough money."); return; }
    saved.data.progress = saved.data.progress && typeof saved.data.progress === "object" ? saved.data.progress : {};
    saved.data.progress.money = money - total;
    adjustItemCount(saved.data, lot[0], qty);
    if (qty === lot[1]) station.shelf.splice(idx, 1);
    else lot[1] -= qty;
    station.till = (Number(station.till) || 0) + total;
    const rev = commitSaveAndStation(saved.key, saved.save, saved.data, homeId, station);
    ws.send(JSON.stringify({
      t: "settled",
      id: `home-buyitem:${crypto.randomBytes(6).toString("hex")}`,
      why: `bought from ${lease.charName || "Trainer"}`,
      delta: { money: -total, items: { [lot[0]]: qty } },
      rev,
      quiet: false,
    }));
    broadcastHomeRoomPacket(homeId, { t: "home", op: "stations", home: homeId, s: normalizeStations(station, homeId) });
    return;
  }

  sendNo(ws, "That home station action is not supported.");
}

export function handleHomeMessage(ctx, message, findSocialTarget) {
  const { ws, char, account, charId, room } = ctx;
  const op = message.op;

  if (op === "doors") {
    ws.send(JSON.stringify({ t: "home", op: "doors", list: buildHomeDoorsList() }));
    return;
  }
  if (op === "market") {
    ws.send(JSON.stringify(buildHomeMarketPacket()));
    return;
  }
  if (op === "mine") {
    sendHomeMine(ws, charId);
    return;
  }
  if (op === "jobs") {
    sendHomeJobs(ws, charId);
    return;
  }

  if (op === "take") {
    const homeId = String(message.home || "");
    const pricing = homeRentAndFee(homeId);
    if (!pricing) {
      sendNo(ws, "That home is not listed for rent.");
      return;
    }
    if (homeLeases.has(homeId)) {
      sendNo(ws, "That home is already rented.");
      return;
    }
    const existingCount = buildHomeMineLeases(charId).length;
    if (existingCount >= HOME_CAP) {
      sendNo(ws, `You already hold ${existingCount} homes. Give one up first.`);
      return;
    }
    const saved = readSaveForEdit(charId, message.rev);
    if (!saved) {
      sendNo(ws, "Your saved game changed. Please reconnect and try again.");
      return;
    }
    const fund = message.fund === undefined ? pricing.rent * 7 : Number(message.fund);
    if (!Number.isSafeInteger(fund) || fund < 0) {
      sendNo(ws, "Invalid move-in rent fund.");
      return;
    }
    const totalCost = pricing.fee + fund;
    const money = Number(saved.data.progress?.money ?? 0);
    if (!Number.isSafeInteger(money) || money < totalCost) {
      sendNo(ws, "You do not have enough money to move in.");
      return;
    }
    saved.data.progress = saved.data.progress && typeof saved.data.progress === "object" ? saved.data.progress : {};
    saved.data.progress.money = money - totalCost;
    const rev = saved.save.rev + 1;
    const nextSaves = new Map(saves);
    nextSaves.set(saved.key, { ...saved.save, data: saved.data, rev, savedAt: Date.now() });
    const lease = {
      home: homeId,
      charId,
      charName: char.name,
      user: account.username,
      district: pricing.homeDef.district,
      tier: pricing.homeDef.tier,
      name: pricing.homeDef.name,
      access: "open",
      rent: pricing.rent,
      fund,
      guests: [],
      at: Date.now(),
    };
    const nextLeases = new Map(homeLeases);
    nextLeases.set(homeId, lease);
    commitHomeChanges(nextSaves, nextLeases);
    if (!homeLayouts.has(homeId)) {
      homeLayouts.set(homeId, []);
      saveMap("home-layouts", homeLayouts);
    }
    if (!homeStations.has(homeId)) {
      homeStations.set(homeId, normalizeStations(null, homeId));
      saveMap("home-stations", homeStations);
    }
    ws.send(JSON.stringify({
      t: "settled",
      id: `home-take:${crypto.randomBytes(8).toString("hex")}`,
      why: "home lease",
      delta: { money: -totalCost },
      rev,
      quiet: true,
    }));
    sendHomeMine(ws, charId);
    broadcastHomeDoorUpdate(homeId, lease);
    broadcastHomeDoorsAll();
    return;
  }

  if (op === "leave") {
    const homeId = String(message.home || "");
    const lease = homeLeases.get(homeId);
    if (!lease || lease.charId !== charId) {
      sendNo(ws, "You do not own that home.");
      return;
    }
    if (message.rev !== undefined) {
      const save = saves.get(`${charId}:MAIN`);
      if (!save?.data || !Number.isSafeInteger(message.rev) || save.rev !== message.rev) {
        sendNo(ws, "Your saved game changed. Please reconnect and try again.");
        return;
      }
    }
    const nextLeases = new Map(homeLeases);
    nextLeases.delete(homeId);
    sqlite.db.transaction(() => sqlite.set("home-leases", Object.fromEntries(nextLeases)))();
    homeLeases.delete(homeId);
    homeLayouts.delete(homeId);
    saveMap("home-layouts", homeLayouts);
    homeStations.delete(homeId);
    saveMap("home-stations", homeStations);
    sendHomeMine(ws, charId);
    broadcastHomeDoorUpdate(homeId, null);
    broadcastHomeDoorsAll();
    return;
  }

  if (op === "fund") {
    const homeId = String(message.home || "");
    const lease = homeLeases.get(homeId);
    const amount = message.n;
    if (!lease || lease.charId !== charId) { sendNo(ws, "You do not own that home."); return; }
    if (!Number.isSafeInteger(amount) || amount <= 0) { sendNo(ws, "Enter a valid amount for the rent fund."); return; }
    const saved = readSaveForEdit(charId, message.rev);
    if (!saved) { sendNo(ws, "Your saved game changed. Please reconnect and try again."); return; }
    const money = Number(saved.data.progress?.money ?? 0);
    const fund = Number.isSafeInteger(lease.fund) ? lease.fund : 0;
    if (!Number.isSafeInteger(money) || money < amount) { sendNo(ws, "There is not enough money for that rent-fund payment."); return; }
    if (!Number.isSafeInteger(fund + amount)) { sendNo(ws, "The rent fund cannot hold a larger balance."); return; }
    if (!Number.isSafeInteger(saved.save.rev + 1)) { sendNo(ws, "Your save cannot accept another update right now."); return; }
    saved.data.progress = saved.data.progress && typeof saved.data.progress === "object" ? saved.data.progress : {};
    saved.data.progress.money = money - amount;
    const rev = saved.save.rev + 1;
    const nextSaves = new Map(saves);
    nextSaves.set(saved.key, { ...saved.save, data: saved.data, rev, savedAt: Date.now() });
    const nextLeases = new Map(homeLeases);
    nextLeases.set(homeId, { ...lease, fund: fund + amount });
    commitHomeChanges(nextSaves, nextLeases);
    ws.send(JSON.stringify({
      t: "settled",
      id: `home-fund:${crypto.randomBytes(8).toString("hex")}`,
      why: "home rent fund",
      delta: { money: -amount },
      rev,
      quiet: true,
    }));
    sendHomeMine(ws, charId);
    return;
  }

  if (op === "access") {
    const homeId = String(message.home || "");
    const lease = homeLeases.get(homeId);
    if (!lease || lease.charId !== charId) { sendNo(ws, "You do not own that home."); return; }
    if (!["open", "friends", "locked"].includes(message.mode)) { sendNo(ws, "That home access setting is invalid."); return; }
    const nextLeases = new Map(homeLeases);
    const updated = { ...lease, access: message.mode };
    nextLeases.set(homeId, updated);
    sqlite.db.transaction(() => sqlite.set("home-leases", Object.fromEntries(nextLeases)))();
    homeLeases.set(homeId, updated);
    sendHomeMine(ws, charId);
    broadcastHomeDoorUpdate(homeId, updated);
    broadcastHomeDoorsAll();
    return;
  }

  if (op === "station") {
    handleHomeStationAction(ctx, message);
    return;
  }

  if (op === "job") {
    const act = message.act;
    const homeId = String(message.home || "");
    const lease = homeLeases.get(homeId);
    if (act === "offer") {
      if (!lease || lease.charId !== charId) { sendNo(ws, "You do not own that home."); return; }
      const price = message.price;
      if (price !== null && (!Number.isSafeInteger(price) || price <= 0 || price > 1_000_000)) {
        sendNo(ws, "Enter a valid training price per game day.");
        return;
      }
      const station = normalizeStations(homeStations.get(homeId), homeId);
      if (price === null) delete station.offer;
      else station.offer = price;
      homeStations.set(homeId, station);
      saveMap("home-stations", homeStations);
      broadcastHomeRoomPacket(homeId, { t: "home", op: "stations", home: homeId, s: normalizeStations(station, homeId) }, ws);
      return;
    }
    if (act === "leave") {
      const station = homeStations.get(homeId);
      const price = station?.offer;
      const requestPrice = message.price;
      const ref = message.mon;
      const stat = message.stat;
      if (!lease || lease.charId === charId || !Number.isSafeInteger(price) || price <= 0 || requestPrice !== price) {
        sendNo(ws, "That training business is not taking Pokémon right now.");
        return;
      }
      if (!ref || !["party", "box"].includes(ref.from) || !Number.isSafeInteger(ref.i) || ref.i < 0 || !Number.isSafeInteger(stat) || stat < 0 || stat > 5) {
        sendNo(ws, "That Pokémon or training stat is invalid.");
        return;
      }
      const saved = readSaveForEdit(charId, message.rev);
      if (!saved) { sendNo(ws, "Your saved game changed. Please reconnect and try again."); return; }
      const found = findMonInData(saved.data, ref);
      if (!found || found.mon.level !== ref.level) {
        sendNo(ws, "That Pokémon is no longer available to train.");
        return;
      }
      const train = homeTrainingValues(found.mon);
      if (!train) { sendNo(ws, "That Pokémon has invalid training data and cannot be sent."); return; }
      const trainStart = train[stat];
      if (trainStart >= 10) { sendNo(ws, "That stat is already fully trained."); return; }
      const duration = Math.ceil((10 - trainStart) / 10 * 7 * GAME_DAY_MS);
      const days = Math.max(1, Math.ceil(duration / GAME_DAY_MS));
      const paid = price * days;
      const ownerSave = saves.get(`${lease.charId}:MAIN`);
      const money = Number(saved.data.progress?.money ?? 0);
      if (!ownerSave?.data || !Number.isSafeInteger(money) || money < paid || !Number.isSafeInteger(paid)) {
        sendNo(ws, "The trainer or their business cannot accept payment right now.");
        return;
      }
      saved.data.progress = saved.data.progress && typeof saved.data.progress === "object" ? saved.data.progress : {};
      saved.data.progress.money = money - paid;
      const now = Date.now();
      const id = crypto.randomBytes(12).toString("hex");
      const mon = found.list.splice(found.idx, 1)[0];
      const job = {
        id,
        charId,
        byName: char.name,
        ownerCharId: lease.charId,
        home: homeId,
        owner: lease.charName || "Trainer",
        stat,
        national: mon.national,
        level: mon.level,
        ...(typeof mon.nick === "string" ? { nick: mon.nick } : {}),
        price,
        paid,
        days,
        since: now,
        due: now + duration,
        trainStart,
        mon,
      };
      const rev = saved.save.rev + 1;
      const nextSaves = new Map(saves);
      nextSaves.set(saved.key, { ...saved.save, data: saved.data, rev, savedAt: now });
      const nextJobs = new Map(homeJobs);
      nextJobs.set(id, job);
      commitHomeJobChanges(nextSaves, nextJobs);
      ws.send(JSON.stringify({
        t: "settled",
        id: `home-job-leave:${id}`,
        why: "home training",
        delta: { money: -paid, take: [{ from: ref.from, i: found.idx, ...(mon.uid ? { uid: mon.uid } : {}) }] },
        rev,
        quiet: true,
      }));
      sendHomeJobs(ws, charId);
      broadcastHomeRoomPacket(homeId, { t: "home", op: "stations", home: homeId, s: normalizeStations(homeStations.get(homeId), homeId) });
      return;
    }
    if (act === "back" || act === "send") {
      const jobId = String(message.id || "");
      const job = homeJobs.get(jobId);
      const isCustomerBack = act === "back" && job?.charId === charId;
      const isOwnerSend = act === "send" && job?.ownerCharId === charId;
      if (!job || (!isCustomerBack && !isOwnerSend)) {
        sendNo(ws, "That training job could not be found.");
        return;
      }
      if (!job.mon || !Number.isSafeInteger(job.stat) || job.stat < 0 || job.stat > 5
        || !Number.isSafeInteger(job.paid) || !Number.isSafeInteger(job.price) || job.price <= 0
        || !Number.isSafeInteger(job.days) || job.days <= 0 || job.paid !== job.price * job.days
        || !Number.isSafeInteger(job.since) || !Number.isSafeInteger(job.due) || job.due <= job.since
        || typeof job.trainStart !== "number" || !Number.isFinite(job.trainStart) || job.trainStart < 0 || job.trainStart > 10
        || typeof job.ownerCharId !== "string" || !job.ownerCharId) {
        sendNo(ws, "That training job has invalid saved data.");
        return;
      }
      const customerKey = `${job.charId}:MAIN`;
      const customerSave = saves.get(customerKey);
      if (isCustomerBack) {
        if (!customerSave?.data || !Number.isSafeInteger(message.rev) || customerSave.rev !== message.rev) {
          sendNo(ws, "Your saved game changed. Please reconnect and try again.");
          return;
        }
      } else if (!customerSave?.data) {
        sendNo(ws, "Customer save is unavailable.");
        return;
      }
      const now = Date.now();
      const earned = trainingCost(job, now);
      const refund = job.paid - earned;
      const data = structuredClone(customerSave.data);
      data.progress = data.progress && typeof data.progress === "object" ? data.progress : {};
      const money = Number(data.progress.money ?? 0);
      if (!Number.isSafeInteger(money) || !Number.isSafeInteger(money + refund)) {
        sendNo(ws, "Customer balance cannot accept this refund.");
        return;
      }
      const mon = structuredClone(job.mon);
      const train = homeTrainingValues(mon);
      if (!train) { sendNo(ws, "That Pokémon has invalid training data and cannot be returned."); return; }
      train[job.stat] = trainingValue(job, now);
      mon.train = train;
      data.progress.money = money + refund;
      addMonToData(data, mon);
      const nextSaves = new Map(saves);
      const customerRev = customerSave.rev + 1;
      nextSaves.set(customerKey, { ...customerSave, data, rev: customerRev, savedAt: now });
      const nextJobs = new Map(homeJobs);
      nextJobs.delete(jobId);

      const ownerKey = `${job.ownerCharId}:MAIN`;
      const ownerSave = saves.get(ownerKey);
      let ownerRev;
      if (earned > 0) {
        if (!ownerSave?.data) { sendNo(ws, "The business owner save is unavailable; your Pokémon remains safe in training."); return; }
        const ownerData = structuredClone(ownerSave.data);
        ownerData.progress = ownerData.progress && typeof ownerData.progress === "object" ? ownerData.progress : {};
        const ownerMoney = Number(ownerData.progress.money ?? 0);
        ownerRev = ownerSave.rev + 1;
        if (!Number.isSafeInteger(ownerMoney) || !Number.isSafeInteger(ownerMoney + earned) || !Number.isSafeInteger(ownerRev)) {
          sendNo(ws, "The business cannot accept its payment right now.");
          return;
        }
        ownerData.progress.money = ownerMoney + earned;
        nextSaves.set(ownerKey, { ...ownerSave, data: ownerData, rev: ownerRev, savedAt: now });
      }
      commitHomeJobChanges(nextSaves, nextJobs);

      const customerPkt = {
        t: "settled",
        id: `home-job-back:${jobId}`,
        why: "home training returned",
        delta: { money: refund, give: [mon] },
        rev: customerRev,
        quiet: true,
      };
      if (isCustomerBack) {
        ws.send(JSON.stringify(customerPkt));
        sendHomeJobs(ws, charId);
      } else {
        const targetPlayer = findSocialTarget?.(room, job.charId);
        if (targetPlayer?.ws?.readyState === WebSocket.OPEN) {
          targetPlayer.ws.send(JSON.stringify(customerPkt));
          sendHomeJobs(targetPlayer.ws, job.charId);
        } else {
          const queue = mailQueue.get(job.charId) ?? [];
          queue.push(customerPkt);
          mailQueue.set(job.charId, queue);
          saveMap("mail-queue", mailQueue);
        }
      }
      if (earned > 0 && ownerRev !== undefined) {
        const ownerPacket = JSON.stringify({
          t: "settled",
          id: `home-job-earned:${jobId}`,
          why: "home training business",
          delta: { money: earned },
          rev: ownerRev,
          quiet: true,
        });
        for (const r of rooms.values()) {
          for (const player of r.values()) {
            if (player.char?.id === job.ownerCharId && player.ws?.readyState === WebSocket.OPEN) player.ws.send(ownerPacket);
          }
        }
      }
      broadcastHomeRoomPacket(job.home, { t: "home", op: "stations", home: job.home, s: normalizeStations(homeStations.get(job.home), job.home) });
      return;
    }
    sendNo(ws, "That training action is not available on this server.");
    return;
  }

  if (op === "layout") {
    const homeId = String(message.home || "");
    if (homeLeases.get(homeId)?.charId !== charId) {
      sendNo(ws, "You do not own that home.");
      return;
    }
    const layout = Array.isArray(message.layout) ? message.layout : [];
    homeLayouts.set(homeId, layout);
    saveMap("home-layouts", homeLayouts);
    ws.send(JSON.stringify({ t: "home", op: "layout", home: homeId, layout }));
    broadcastHomeRoomPacket(homeId, { t: "home", op: "layout", home: homeId, layout });
    return;
  }

  if (op === "stations") {
    const homeId = String(message.home || "");
    if (homeLeases.get(homeId)?.charId !== charId) {
      sendNo(ws, "You do not own that home.");
      return;
    }
    const normalized = normalizeStations(message.s, homeId);
    homeStations.set(homeId, normalized);
    saveMap("home-stations", homeStations);
    ws.send(JSON.stringify({ t: "home", op: "stations", home: homeId, s: normalized }));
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
      fund: 0,
      guests: [],
      at: Date.now(),
    };
    homeLeases.set(homeId, lease);
    saveMap("home-leases", homeLeases);
    ws.send(JSON.stringify({
      t: "settled",
      id: "st_home_" + crypto.randomBytes(6).toString("hex"),
      why: "home lease",
      delta: { money: -rent },
      rev: Date.now(),
      quiet: true,
    }));
    sendHomeMine(ws, charId);
    return;
  }

  if (op === "invite") {
    const homeId = String(message.home || "");
    const lease = homeLeases.get(homeId);
    if (!lease || lease.charId !== charId) {
      sendNo(ws, "You do not own that home.");
      return;
    }
    const targetPlayer = findSocialTarget?.(room, message.to);
    if (hasBlockedUser(targetPlayer?.char?.user, account.username)) {
      sendNo(ws, "This player does not accept requests from you.");
      return;
    }
    if (targetPlayer?.char?.id) {
      const guests = Array.isArray(lease.guests) ? [...lease.guests] : [];
      if (!guests.some(([gid]) => gid === targetPlayer.char.id)) {
        guests.push([targetPlayer.char.id, targetPlayer.char.name || "Trainer"]);
        const updated = { ...lease, guests };
        homeLeases.set(homeId, updated);
        saveMap("home-leases", homeLeases);
        sendHomeMine(ws, charId);
      }
      if (targetPlayer.ws?.readyState === WebSocket.OPEN) {
        targetPlayer.ws.send(JSON.stringify({ t: "home", op: "invited", home: homeId, name: char.name }));
      }
    }
    return;
  }

  if (op === "kick") {
    const homeId = String(message.home || "");
    const lease = homeLeases.get(homeId);
    if (!lease || lease.charId !== charId) {
      sendNo(ws, "You do not own that home.");
      return;
    }
    const targetPlayer = findSocialTarget?.(room, message.to);
    if (targetPlayer?.ws?.readyState === WebSocket.OPEN) {
      targetPlayer.ws.send(JSON.stringify({ t: "home", op: "out", home: homeId, text: "The host has asked you to step outside." }));
    }
    return;
  }

  console.warn(`[WS HOME UNHANDLED OP] op='${op}' from ${char?.name || id}:`, JSON.stringify(message));
  sendNo(ws, "That Home action is not available on this server yet.");
}
