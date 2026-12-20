import crypto from "node:crypto";
import { WebSocket } from "ws";
import { roomPiles, farmPlots, playerMarks, regionMarks, worldEdits, worldEvents, matchmakingQueue, charFactions, saves, daycareState, maskKits, snagState, boards, reports, safetyRules, activeParties, saveMap, characters, rooms, liftStates, users, guilds, harvestDrives, tourneys, mailQueue } from "../state.js";
import { getRegionMarks, getPlayerInitialMarks, getActiveRegionPiles, getRegionFarmCrops, FARM_RIPE_MS, FARM_KEPT_MS } from "../dig.js";
import { getWorldItem, getWorldItemFlag } from "../world-items.js";
import { isStaff } from "../utils.js";
import { broadcastToRoom, findActiveParty, broadcastPartyState } from "../rooms.js";
import { normalizeFrameTs, forRegionPlayers, normalizePartyList, buildRosterPlayerEntry } from "./movement.js";
import { getMissionDef, setTrainerDefeatHook } from "./battle.js";
import { handleContestMessage, handleRaidMessage, handleBossMessage, releaseHeldContest } from "./minigames.js";
import { syncPartyHost } from "./party-host.js";

setTrainerDefeatHook((ctx, npcKey, result) => {
  if (result === "won" && npcKey.includes("kanto-gardenia-debut:crash-grunt")) {
    releaseHeldContest(ctx);
  }
});

function getNormalizedFactionRec(charId) {
  const raw = charFactions.get(charId);
  const rec = {
    factions: {},
    codes: Array.isArray(raw?.codes) ? raw.codes : [],
    left: Array.isArray(raw?.left) ? raw.left : [],
    codename: typeof raw?.codename === "string" ? raw.codename : "",
  };
  if (raw?.factions && typeof raw.factions === "object") {
    for (const [k, v] of Object.entries(raw.factions)) {
      if (Number.isFinite(Number(v))) rec.factions[k] = Number(v);
    }
  } else if (raw?.faction) {
    rec.factions[String(raw.faction)] = Number.isFinite(Number(raw.standing)) ? Number(raw.standing) : 100;
  }
  return rec;
}

let nextFireId = 1;

const LIFT_TRAVEL_MS = 800;
const LIFT_DWELL_MS = 4000;
const LIFT_REOPEN_THRESHOLD_MS = 400;

function computeLiftSchedule(state) {
  let from = state?.from ?? 0;
  let t0 = state?.t0 ?? 0;
  return (Array.isArray(state?.stops) ? state.stops : []).map((stop) => {
    const arrive = t0 + Math.abs(stop - from) * LIFT_TRAVEL_MS;
    const leave = arrive + 1600 + LIFT_DWELL_MS;
    from = stop;
    t0 = leave;
    return { stop, arrive, leave };
  });
}

function liftPositionAt(state, now) {
  let pos = state?.from ?? 0;
  let departAt = state?.t0 ?? 0;
  for (const seg of computeLiftSchedule(state)) {
    if (now < seg.arrive) {
      const dir = Math.sign(seg.stop - pos);
      return now <= departAt ? pos : pos + dir * (now - departAt) / LIFT_TRAVEL_MS;
    }
    if (now < seg.leave) return seg.stop;
    pos = seg.stop;
    departAt = seg.leave;
  }
  return pos;
}

export function stepLiftState(curState, stop, now = Date.now()) {
  const e = curState || { from: 0, t0: 0, stops: [] };
  if (!Number.isInteger(stop) || stop < 0 || stop >= 32) return e;
  const schedule = computeLiftSchedule(e);
  const activeIdx = schedule.findIndex((seg) => seg.leave > now);
  if (activeIdx < 0) {
    return {
      from: e.stops.length ? e.stops[e.stops.length - 1] : e.from,
      t0: now,
      stops: [stop],
    };
  }
  const baseFrom = activeIdx > 0 ? schedule[activeIdx - 1].stop : e.from;
  const baseT0 = activeIdx > 0 ? schedule[activeIdx - 1].leave : e.t0;
  const tail = e.stops.slice(activeIdx);
  const curSeg = schedule[activeIdx];
  if (
    (curSeg.stop === stop && (now < curSeg.arrive || now < curSeg.leave - 800 + LIFT_REOPEN_THRESHOLD_MS))
    || tail.slice(1).includes(stop)
  ) {
    return e;
  }
  const pos = liftPositionAt(e, now);
  const between = (a, b) => (stop - a) * (stop - b) < 0;
  if (now < curSeg.arrive && between(pos, curSeg.stop) && Math.abs(stop - pos) >= 0.5) {
    return { from: baseFrom, t0: baseT0, stops: [stop, ...tail] };
  }
  for (let idx = 1; idx < tail.length; idx++) {
    if (between(tail[idx - 1], tail[idx])) {
      return { from: baseFrom, t0: baseT0, stops: [...tail.slice(0, idx), stop, ...tail.slice(idx)] };
    }
  }
  return { from: baseFrom, t0: baseT0, stops: [...tail, stop] };
}
let nextSnackId = 1;
const roomFires = new Map(); // place -> Map<fireId, fire>
const roomSnacks = new Map(); // place -> Map<snackId, snack>
const gymLines = new Map(); // `${channel}:${gym}` -> { key, channel, gym, active, queue }
const GYM_TURN_MS = 180_000;

function gymLineKey(channel, gym) {
  return `${channel || ""}:${gym}`;
}

function pruneGymLine(line) {
  line.queue = line.queue.filter((entry) => entry.ws?.readyState === WebSocket.OPEN);
  if (line.active && line.active.ws?.readyState !== WebSocket.OPEN) {
    line.active = null;
  }
}

function broadcastGymRoom(room, payload) {
  if (!room) return;
  const raw = JSON.stringify(payload);
  for (const [, player] of room) {
    if (player.ws?.readyState === WebSocket.OPEN) {
      player.ws.send(raw);
    }
  }
}

function syncGymQueueWaiters(line) {
  pruneGymLine(line);
  if (!line.active && line.queue.length > 0) {
    const first = line.queue[0];
    if (first.ws?.readyState === WebSocket.OPEN && !first.calledUp) {
      first.calledUp = true;
      first.ws.send(JSON.stringify({ t: "gym", gym: line.gym, op: "queue", up: true, ms: GYM_TURN_MS }));
    }
  }
  const nowName = line.active?.name || line.queue[0]?.name || "";
  for (let idx = 0; idx < line.queue.length; idx++) {
    const entry = line.queue[idx];
    if (idx === 0 && !line.active) continue;
    if (entry.ws?.readyState === WebSocket.OPEN) {
      entry.ws.send(JSON.stringify({
        t: "gym",
        gym: line.gym,
        op: "queue",
        up: false,
        you: idx + 1,
        size: line.queue.length,
        now: nowName,
      }));
    }
  }
  if (!line.active && line.queue.length === 0) {
    gymLines.delete(line.key);
  }
}

export function releasePlayerGymLines(playerId, room = null) {
  for (const [, line] of [...gymLines.entries()]) {
    let changed = false;
    const prevLen = line.queue.length;
    line.queue = line.queue.filter((entry) => entry.id !== playerId);
    if (line.queue.length !== prevLen) changed = true;
    if (line.active?.id === playerId) {
      const prev = line.active;
      line.active = null;
      changed = true;
      broadcastGymRoom(room, { t: "gym", op: "battle", gym: line.gym, on: false, id: prev.id, name: prev.name, result: "quit" });
    }
    if (changed) syncGymQueueWaiters(line);
  }
}

function handleGymMessage(ctx, message) {
  const { ws, room, id, char, channel } = ctx;
  const gym = String(message.gym || "");
  const op = String(message.op || "");
  if (!gym || gym.length > 80 || !op) return;

  const key = gymLineKey(channel, gym);
  let line = gymLines.get(key);
  if (!line) {
    line = { key, channel: channel || "", gym, active: null, queue: [] };
    gymLines.set(key, line);
  }
  pruneGymLine(line);
  const name = char?.name || "Trainer";

  if (op === "join") {
    // Leave any other gym queues before joining this one
    for (const [, other] of [...gymLines.entries()]) {
      if (other.key !== key) {
        const idx = other.queue.findIndex((e) => e.id === id);
        if (idx >= 0) {
          other.queue.splice(idx, 1);
          syncGymQueueWaiters(other);
        }
      }
    }
    let entry = line.queue.find((e) => e.id === id);
    if (!entry) {
      entry = { id, name, ws, calledUp: false };
      line.queue.push(entry);
    } else {
      entry.ws = ws;
      entry.name = name;
    }
    if (!line.active && line.queue[0]?.id === id) {
      entry.calledUp = true;
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ t: "gym", gym, op: "queue", up: true, ms: GYM_TURN_MS }));
      }
    } else {
      const pos = line.queue.findIndex((e) => e.id === id) + 1;
      const nowName = line.active?.name || line.queue[0]?.name || "";
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ t: "gym", gym, op: "queue", up: false, you: pos, size: line.queue.length, now: nowName }));
      }
    }
    return;
  }

  if (op === "start") {
    const lv = Number.isFinite(Number(message.lv)) && Number(message.lv) > 0 ? Math.floor(Number(message.lv)) : 0;
    line.queue = line.queue.filter((e) => e.id !== id);
    line.active = { id, name, ws, lv };
    broadcastGymRoom(room, { t: "gym", op: "battle", gym, on: true, id, name, ...(lv ? { lv } : {}) });
    syncGymQueueWaiters(line);
    return;
  }

  if (op === "done") {
    const result = message.result === "won" || message.result === "lost" ? message.result : "quit";
    line.queue = line.queue.filter((e) => e.id !== id);
    if (line.active?.id === id) {
      line.active = null;
      broadcastGymRoom(room, { t: "gym", op: "battle", gym, on: false, id, name, result });
    }
    syncGymQueueWaiters(line);
    return;
  }

  if (op === "leave") {
    line.queue = line.queue.filter((e) => e.id !== id);
    if (line.active?.id === id) {
      line.active = null;
      broadcastGymRoom(room, { t: "gym", op: "battle", gym, on: false, id, name, result: "quit" });
    }
    syncGymQueueWaiters(line);
  }
}

// ----- Party Co-op Alpha Hunt -----
// Map<huntId, {id, national, name, place, hp, maxHp, partyId, members: Set<charId>, loot, startedAt}>
const activeAlphaHunts = new Map();
let nextAlphaId = 1;

// Loot table: indexed by national number for thematic drops, fallback to generic
function alphaLootFor(national) {
  const loot = { ultraBall: 2 };
  // Every 5th national group gets a special berry/item
  const tier = Math.floor(national / 50) % 4;
  if (tier === 0) loot.sitrusBerry = 2;
  else if (tier === 1) loot.hyperPotion = 1;
  else if (tier === 2) loot.rareCandy = 1;
  else loot.superPotion = 2;
  return loot;
}

function sendToAlphaMembers(hunt, pkt, exclude = null) {
  const pktStr = typeof pkt === "string" ? pkt : JSON.stringify(pkt);
  for (const charId of hunt.members) {
    if (charId === exclude) continue;
    // Find the player's ws across all rooms
    for (const room of rooms.values()) {
      for (const [, p] of room) {
        if (p.charId === charId && p.ws.readyState === WebSocket.OPEN) {
          p.ws.send(pktStr);
        }
      }
    }
  }
}

// Grant loot items into each member's save and send a 'settled' delta so the client
// updates the bag immediately without a reload. Same pattern as grantQuestReward.
function grantCoopLoot(hunt) {
  for (const charId of hunt.members) {
    const saveKey = `${charId}:MAIN`;
    const currentSave = saves.get(saveKey);
    let rev = Date.now();
    if (currentSave?.data && typeof currentSave.data === "object") {
      const data = structuredClone(currentSave.data);
      const inventory = data.items && typeof data.items === "object" && !Array.isArray(data.items)
        ? data.items : {};
      for (const [item, qty] of Object.entries(hunt.loot)) {
        inventory[item] = Math.max(0, Number(inventory[item] ?? 0)) + qty;
      }
      data.items = inventory;
      rev = (currentSave.rev ?? 0) + 1;
      saves.set(saveKey, { ...currentSave, data, rev, savedAt: Date.now() });
    }
    // Push 'settled' so the client applies the delta to the live bag
    for (const room of rooms.values()) {
      for (const [, p] of room) {
        if (p.charId === charId && p.ws.readyState === WebSocket.OPEN) {
          p.ws.send(JSON.stringify({
            t: "settled",
            id: `coop_${hunt.id}_${charId}`,
            why: `coop hunt: ${hunt.name}`,
            delta: { items: hunt.loot },
            rev,
            quiet: true,
          }));
        }
      }
    }
  }
  saveMap("saves", saves);
}

function getActivePlaceFires(place) {
  const map = roomFires.get(place);
  if (!map) return [];
  const now = Date.now();
  const list = [];
  for (const [fid, f] of map) {
    if (f.until <= now) {
      map.delete(fid);
      continue;
    }
    const rem = f.lit ? Math.max(1, f.until - now) : 0;
    list.push([f.id, f.x, f.z, rem, f.ownerId, f.mult || 0]);
  }
  return list;
}

function getActivePlaceSnacks(place) {
  const map = roomSnacks.get(place);
  if (!map) return [];
  const now = Date.now();
  const list = [];
  for (const [sid, s] of map) {
    if (s.until <= now) {
      map.delete(sid);
      continue;
    }
    list.push([s.id, s.x, s.z, Math.max(1, s.until - now), s.ownerId, s.visitor || 0, s.g || 0]);
  }
  return list;
}

function handleWorldItemPickup(ctx, message) {
  const { ws, charId, id, room, currentRegion } = ctx;
  const itemId = String(message.id ?? "");
  const fail = (why) => {
    ws.send(JSON.stringify({ t: "w", no: { op: message.op, id: itemId, why } }));
  };
  let item;
  try {
    item = getWorldItem(currentRegion, itemId);
  } catch (error) {
    console.error(`[WORLD ITEMS] could not load item data for ${currentRegion}: ${error.message}`);
    fail("off");
    return;
  }
  if (!item || typeof item.item !== "string" || !item.item) {
    fail("off");
    return;
  }

  const player = room.get(id);
  const at = player?.lastA ?? player?.state?.a ?? player?.join?.a;
  const x = Number(at?.[0]);
  const z = Number(at?.[2] ?? at?.[1]);
  const itemX = Number(item.x);
  const itemZ = Number(item.z);
  if (!Number.isFinite(x) || !Number.isFinite(z)
    || !Number.isFinite(itemX) || !Number.isFinite(itemZ)
    || Math.hypot(x - itemX, z - itemZ) > 3) {
    fail("far");
    return;
  }

  const flag = getWorldItemFlag(currentRegion, item);
  if (!flag) {
    fail("gone");
    return;
  }
  const marks = playerMarks.get(charId) ?? [];
  const markSet = new Set(marks.map((entry) => Array.isArray(entry) ? entry[0] : entry));
  if (markSet.has(flag)) {
    ws.send(JSON.stringify({ t: "marks", add: [[flag, 0]] }));
    return;
  }

  const quantity = Math.max(1, Math.round(Number(item.n) || 1));
  const saveKey = `${charId}:MAIN`;
  const currentSave = saves.get(saveKey);
  let rev = Date.now();
  if (currentSave?.data && typeof currentSave.data === "object") {
    const data = structuredClone(currentSave.data);
    const inventory = data.items && typeof data.items === "object" && !Array.isArray(data.items)
      ? data.items
      : {};
    inventory[item.item] = Math.max(0, Number(inventory[item.item] ?? 0)) + quantity;
    data.items = inventory;
    rev = (currentSave.rev ?? 0) + 1;
    saves.set(saveKey, { ...currentSave, data, rev, savedAt: Date.now() });
    saveMap("saves", saves);
  }

  markSet.add(flag);
  playerMarks.set(charId, [...markSet]);
  saveMap("marks", playerMarks);
  ws.send(JSON.stringify({
    t: "settled",
    id: `world_item_${charId}_${item.id}`,
    why: "world item",
    delta: { items: { [item.item]: quantity } },
    rev,
    quiet: true,
  }));
  ws.send(JSON.stringify({ t: "marks", add: [[flag, 0]] }));
  ws.send(JSON.stringify({
    t: "w",
    got: { id: item.id, what: "take", items: { [item.item]: quantity } },
  }));
}

function processGameplay(ctx, message) {

  const type = message.t;
  const { ws, char, account, id, charId } = ctx;
  const room = ctx.room;
  const currentRegion = ctx.currentRegion;

      if (type === "loot") {
        const op = message.op;
        if (op === "drop") {
          const pileId = "loot_" + Date.now() + "_" + crypto.randomBytes(4).toString("hex");
          const rev = (message.rev ?? 0) + 1;
          const droppedMoney = Math.max(0, Number(message.money ?? 0));
          const droppedItems = message.items && typeof message.items === "object" ? message.items : {};
          const ownerCharId = typeof message.by === "string" && message.by ? message.by : char.id;
          const ownerName = characters.get(ownerCharId)?.name || char.name;

          const pile = {
            id: pileId,
            from: char.name,
            dropperCharId: char.id,
            by: ownerCharId,
            byName: ownerName,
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
          ws.send(JSON.stringify({
            t: "fell",
            at: { place: currentRegion, x: pile.x, z: pile.z, left: pile.left },
          }));

          const pilesPayload = JSON.stringify({
            t: "piles",
            place: currentRegion,
            list: getActiveRegionPiles(currentRegion),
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
            ws.send(JSON.stringify({ t: "refused", of: "loot", why: "loot already taken", text: "That loot has already been taken." }));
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
                of: "loot",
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

          const dropperCharId = pile.dropperCharId || pile.by;
          if (dropperCharId) {
            for (const [, other] of room) {
              if (other.charId === dropperCharId && other.ws.readyState === WebSocket.OPEN) {
                other.ws.send(JSON.stringify({ t: "fell", at: null }));
              }
            }
          }

          const pilesPayload = JSON.stringify({
            t: "piles",
            place: currentRegion,
            list: getActiveRegionPiles(currentRegion),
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
        } else if (type === "marks") {
          const items = Array.isArray(message.add)
            ? message.add
            : (Array.isArray(message.f) ? message.f : []);
          for (const item of items) {
            const flag = typeof item === "string" ? item : (Array.isArray(item) ? item[0] : item?.f);
            const ms = typeof item === "object" && !Array.isArray(item) ? (item?.ms || 0) : (Array.isArray(item) ? (item[1] || 0) : 0);
            if (flag) {
              markSet.add(flag);
              regMap.set(flag, { ms, expireAt: ms > 0 ? Date.now() + ms : 0 });
              addTuples.push([flag, ms]);
            }
          }
          if (Array.isArray(message.del)) {
            for (const item of message.del) {
              const flag = typeof item === "string" ? item : item?.[0];
              if (flag) {
                markSet.delete(flag);
                regMap.delete(flag);
                delFlags.push(flag);
              }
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
        const car = typeof message.car === "string" ? message.car.slice(0, 128) : "";
        const stop = Number(message.stop);
        if (!car || !Number.isInteger(stop) || stop < 0 || stop >= 32) return;
        const next = stepLiftState(liftStates.get(car), stop, Date.now());
        liftStates.set(car, next);
        const liftPayload = JSON.stringify({ t: "lift", id, car, stop, from: next.from, t0: next.t0, stops: next.stops });
        const sentSockets = new Set();
        for (const rMap of rooms.values()) {
          for (const member of rMap.values()) {
            if (member.ws?.readyState === WebSocket.OPEN && !sentSockets.has(member.ws)) {
              sentSockets.add(member.ws);
              member.ws.send(liftPayload);
            }
          }
        }
        if (ws?.readyState === WebSocket.OPEN && !sentSockets.has(ws)) {
          ws.send(liftPayload);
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

      if (type === "edit" || type === "art") {
        const regionKey = message.region || currentRegion;
        const current = worldEdits.get(regionKey);
        const normalized = Array.isArray(current)
          ? { at: Date.now(), rows: [] }
          : (current && typeof current === "object" ? { at: Number(current.at) || 0, rows: Array.isArray(current.rows) ? current.rows : [] } : { at: 0, rows: [] });
        const at = Number(message.at) || Date.now();
        if (Array.isArray(message.rows) && message.rows.length) {
          const merged = new Map(normalized.rows.map((row) => [`${row[0]}|${row[1]}`, row]));
          for (const row of message.rows) {
            if (Array.isArray(row) && row.length >= 2) merged.set(`${row[0]}|${row[1]}`, [row[0], row[1], row[2] ?? null, at]);
          }
          worldEdits.set(regionKey, { at: Math.max(normalized.at, at), rows: [...merged.values()] });
          saveMap("world-edits", worldEdits);
        }
        for (const [otherId, other] of room) {
          if (otherId !== id && other.ws.readyState === WebSocket.OPEN) {
            other.ws.send(JSON.stringify({ t: type, id, ...message, by: char.name, at }));
          }
        }
        return;
      }

      if (type === "turf") {
        const at = Date.now();
        for (const [otherId, other] of room) {
          if (otherId !== id && other.ws.readyState === WebSocket.OPEN) {
            other.ws.send(JSON.stringify({ t: "turf", id, ...message, by: char.name, at }));
          }
        }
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
      if (type === "fc") {
        for (const [otherId, other] of room) {
          if (otherId !== id && other.ws.readyState === WebSocket.OPEN) {
            other.ws.send(JSON.stringify({ t: type, id, from: id, ...message }));
          }
        }
        return;
      }
      if (type === "ct") {
        handleContestMessage(ctx, message);
        return;
      }
      if (type === "gym") {
        handleGymMessage(ctx, message);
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

      if (type === "tw") {
        ws.send(JSON.stringify({ t: "tw", ok: true, ...message }));
        return;
      }

      if (type === "fa") {
        if (Array.isArray(message.c)) {
          let maxSeq = 0;
          let hasHealAction = false;
          for (const frame of message.c) {
            if (Array.isArray(frame)) {
              if (typeof frame[0] === "number" && frame[0] > maxSeq) {
                maxSeq = frame[0];
              }
              if (frame[2] === 14) {
                hasHealAction = true;
              }
            }
          }
          if (hasHealAction) {
            const saveKey = `${charId}:MAIN`;
            const save = saves.get(saveKey);
            if (save?.data && Array.isArray(save.data.party)) {
              const healedMons = [];
              for (const mon of save.data.party) {
                if (!mon || typeof mon !== "object" || mon.egg) continue;
                mon.hp = 1;
                mon.status = 0;
                mon.injuries = 0;
                if (mon.uid) {
                  healedMons.push({ uid: mon.uid, hp: 1, status: 0, injuries: 0 });
                }
              }
              save.rev = (save.rev ?? 0) + 1;
              save.savedAt = Date.now();
              saveMap("saves", saves);
              if (healedMons.length > 0) {
                ws.send(JSON.stringify({
                  t: "settled",
                  id: `heal-${crypto.randomBytes(6).toString("hex")}`,
                  why: "a fight",
                  delta: { mons: healedMons },
                  rev: save.rev,
                  quiet: true,
                }));
                ws.send(JSON.stringify({ t: "held", h: save.data.party }));
              }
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
        const upd = { id };
        if (message.look !== undefined) {
          if (player) player.look = message.look;
          upd.look = message.look;
        }
        if (message.party !== undefined) {
          const normalizedParty = normalizePartyList(message.party);
          if (player) player.party = normalizedParty;
          upd.party = normalizedParty;
        }
        if (typeof message.lg === "string" && message.lg) {
          if (player) player.lg = message.lg;
          upd.lg = message.lg;
        }
        if (message.card !== undefined) {
          if (player) player.card = message.card;
          upd.card = message.card;
        }
        if (message.desk !== undefined) {
          if (player) player.desk = message.desk;
          upd.desk = message.desk;
        }
        if (message.cy !== undefined) {
          if (player) player.cy = message.cy;
          upd.cy = message.cy;
        }
        const hasUpdFields = Object.keys(upd).length > 1;
        if (hasUpdFields) {
          const rosterUpdPkt = JSON.stringify({ t: "roster", upd: [upd] });
          const sentSockets = new Set();
          forRegionPlayers(currentRegion, (otherId, other) => {
            if (otherId !== id && other.ws.readyState === WebSocket.OPEN) {
              other.ws.send(rosterUpdPkt);
              sentSockets.add(other.ws);
            }
          });
          const myParty = findActiveParty(id);
          if (myParty) {
            for (const m of myParty.members) {
              if (m.id !== id && m.ws?.readyState === WebSocket.OPEN && !sentSockets.has(m.ws)) {
                m.ws.send(rosterUpdPkt);
              }
            }
          }
        }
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
        const charCare = daycareState.get(charId) ?? { steps: 0, slots: [] };
        if (message.op === "walk") {
          charCare.steps = (charCare.steps || 0) + (Number(message.n) || 1);
          daycareState.set(charId, charCare);
          saveMap("daycare-state", daycareState);
          ws.send(JSON.stringify({ t: "care", op: "walk", n: charCare.steps, ok: true }));
          return;
        }
        if (message.op === "leave" && message.uid) {
          charCare.slots = Array.isArray(charCare.slots) ? charCare.slots : [];
          if (!charCare.slots.includes(message.uid)) charCare.slots.push(message.uid);
          daycareState.set(charId, charCare);
          saveMap("daycare-state", daycareState);
        } else if (message.op === "take" && message.uid) {
          charCare.slots = (Array.isArray(charCare.slots) ? charCare.slots : []).filter((u) => u !== message.uid);
          daycareState.set(charId, charCare);
          saveMap("daycare-state", daycareState);
        }
        ws.send(JSON.stringify({ t: "care", ok: true, op: message.op || "answer", n: message.n ?? 0 }));
        return;
      }

      if (type === "table") {
        const roundId = message.round || Math.floor(Date.now() / 10000);
        if (message.op === "spin" || message.op === "bet") {
          const seed = crypto.randomInt(0, 1_000_000);
          const landed = crypto.randomInt(0, 37);
          const stake = Math.max(1, Math.min(10000, Math.floor(Number(message.stake || 10))));
          const saveKey = `${charId}:MAIN`;
          const save = saves.get(saveKey);
          const coins = Number(save?.data?.items?.coins ?? Infinity);
          if (Number.isFinite(coins) && coins < stake) {
            ws.send(JSON.stringify({ t: "refused", of: "table", why: "coins", text: "You do not have enough Coins." }));
            return;
          }
          const picked = Number(message.number ?? message.side ?? -1);
          const won = picked >= 0 && picked <= 36 ? picked === landed : (landed > 0 && landed % 2 === 0);
          const payout = won ? stake * 2 : 0;
          const net = payout - stake;
          const settleId = "st_table_" + crypto.randomBytes(6).toString("hex");
          const rev = (save?.rev ?? 0) + 1;
          if (save?.data) {
            const nextData = structuredClone(save.data);
            nextData.items = nextData.items && typeof nextData.items === "object" ? nextData.items : {};
            nextData.items.coins = Math.max(0, Number(nextData.items.coins ?? 0) + net);
            saves.set(saveKey, { ...save, data: nextData, rev, savedAt: Date.now() });
            saveMap("saves", saves);
          }
          ws.send(JSON.stringify({
            t: "settled",
            id: settleId,
            why: "roulette",
            delta: { items: { coins: net } },
            rev: save ? rev : Date.now(),
            quiet: true,
          }));
          const spunPkt = JSON.stringify({
            t: "table",
            op: "spun",
            round: roundId,
            seed,
            at: landed,
            wins: won ? [{ name: char.name, me: true, net: payout }] : [],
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
                wins: won ? [{ name: char.name, me: false, net: payout }] : [],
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


      if (type === "fire") {
        const player = room.get(id);
        const place = player?.place || currentRegion;
        let placeFires = roomFires.get(place);
        if (!placeFires) {
          placeFires = new Map();
          roomFires.set(place, placeFires);
        }
        const op = message.op;
        if (op === "lay") {
          const fireId = `f_${nextFireId++}`;
          const x = Number(message.x ?? 0);
          const z = Number(message.z ?? 0);
          const unlitTtlMs = 600_000; // 10 min — unlit pile waits for a Fire move to light it
          const fire = {
            id: fireId,
            x,
            z,
            lit: false,
            until: Date.now() + unlitTtlMs,
            ownerId: id,
            ownerName: char.name,
            mult: 0,
          };
          placeFires.set(fireId, fire);
          const pkt = JSON.stringify({
            t: "fire",
            op: "fire",
            f: [fire.id, fire.x, fire.z, 0, fire.ownerId, 0],
            name: char.name,
          });
          if (ws.readyState === WebSocket.OPEN) ws.send(pkt);
          for (const [otherId, other] of room) {
            if (otherId !== id && other.ws.readyState === WebSocket.OPEN) {
              other.ws.send(pkt);
            }
          }
          const timer = setTimeout(() => {
            const cur = placeFires.get(fireId);
            if (cur && !cur.lit && cur.until <= Date.now()) {
              placeFires.delete(fireId);
              const gonePkt = JSON.stringify({ t: "fire", op: "gone", id: fireId, why: "out" });
              for (const [, p] of room) {
                if (p.ws.readyState === WebSocket.OPEN) p.ws.send(gonePkt);
              }
            }
          }, unlitTtlMs + 100);
          timer.unref?.();
          return;
        }
        if (op === "light") {
          const fireId = String(message.id || "");
          let fire = placeFires.get(fireId);
          if (!fire) {
            for (const m of roomFires.values()) {
              if (m.has(fireId)) { fire = m.get(fireId); break; }
            }
          }
          if (!fire) return;
          const litTtlMs = 480_000; // 8 min — matches original game bN=48e4
          fire.lit = true;
          fire.until = Date.now() + litTtlMs;
          const pkt = JSON.stringify({
            t: "fire",
            op: "fire",
            f: [fire.id, fire.x, fire.z, litTtlMs, fire.ownerId, fire.mult || 0],
            name: fire.ownerName || char.name,
          });
          if (ws.readyState === WebSocket.OPEN) ws.send(pkt);
          for (const [otherId, other] of room) {
            if (otherId !== id && other.ws.readyState === WebSocket.OPEN) {
              other.ws.send(pkt);
            }
          }
          const timer = setTimeout(() => {
            if (fire.until <= Date.now()) {
              for (const m of roomFires.values()) m.delete(fire.id);
              const gonePkt = JSON.stringify({ t: "fire", op: "gone", id: fire.id, why: "out" });
              for (const [, p] of room) {
                if (p.ws.readyState === WebSocket.OPEN) p.ws.send(gonePkt);
              }
            }
          }, litTtlMs + 100);
          timer.unref?.();
          return;
        }
        if (op === "list") {
          ws.send(JSON.stringify({ t: "fire", op: "list", place, fires: getActivePlaceFires(place) }));
          return;
        }
        return;
      }

      if (type === "snack") {
        const player = room.get(id);
        const place = player?.place || currentRegion;
        let placeSnacks = roomSnacks.get(place);
        if (!placeSnacks) {
          placeSnacks = new Map();
          roomSnacks.set(place, placeSnacks);
        }
        const op = message.op;
        if (op === "lay") {
          const snackId = `s_${nextSnackId++}`;
          const x = Number(message.x ?? 0);
          const z = Number(message.z ?? 0);
          const g = Number(message.g ?? 0);
          const ttlMs = 720_000; // 12 min — matches original game Mf.lastMs=72e4
          const snack = {
            id: snackId,
            x,
            z,
            until: Date.now() + ttlMs,
            ownerId: id,
            visitor: 0,
            g,
          };
          placeSnacks.set(snackId, snack);
          const pkt = JSON.stringify({
            t: "snack",
            op: "snack",
            s: [snack.id, snack.x, snack.z, ttlMs, snack.ownerId, 0, snack.g],
            name: char.name,
          });
          if (ws.readyState === WebSocket.OPEN) ws.send(pkt);
          for (const [otherId, other] of room) {
            if (otherId !== id && other.ws.readyState === WebSocket.OPEN) {
              other.ws.send(pkt);
            }
          }
          const timer = setTimeout(() => {
            if (snack.until <= Date.now()) {
              placeSnacks.delete(snackId);
              const gonePkt = JSON.stringify({ t: "snack", op: "gone", id: snackId, why: "out" });
              for (const [, p] of room) {
                if (p.ws.readyState === WebSocket.OPEN) p.ws.send(gonePkt);
              }
            }
          }, ttlMs + 100);
          timer.unref?.();
          return;
        }
        if (op === "list") {
          ws.send(JSON.stringify({ t: "snack", op: "list", place, snacks: getActivePlaceSnacks(place) }));
          return;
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
          const settleId = "st_cook_" + crypto.randomBytes(6).toString("hex");
          const saveKey = `${charId}:MAIN`;
          const save = saves.get(saveKey);
          const rev = (save?.rev ?? 0) + 1;
          if (save?.data) {
            const nextData = structuredClone(save.data);
            nextData.items = nextData.items && typeof nextData.items === "object" ? nextData.items : {};
            nextData.items.gourmetSnack = Number(nextData.items.gourmetSnack ?? 0) + 1;
            saves.set(saveKey, { ...save, data: nextData, rev, savedAt: Date.now() });
            saveMap("saves", saves);
          }
          ws.send(JSON.stringify({
            t: "settled",
            id: settleId,
            why: "cook",
            delta: { items: { gourmetSnack: 1 } },
            rev: save ? rev : Date.now(),
            quiet: true,
          }));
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
        const rec = getNormalizedFactionRec(charId);
        const op = message.op || "standing";

        if (op === "done" && message.mission) {
          const def = getMissionDef(String(message.mission));
          const stepIdx = Number.isInteger(Number(message.step)) ? Number(message.step) : 0;
          const stepDef = def?.steps?.[stepIdx];
          const primaryFaction = def?.faction || String(message.faction || Object.keys(rec.factions)[0] || "rangers");
          const standingMap = {};

          const addStanding = (obj) => {
            if (!obj || typeof obj !== "object") return;
            for (const [team, pts] of Object.entries(obj)) {
              const n = Math.floor(Number(pts) || 0);
              if (n !== 0) standingMap[team] = (standingMap[team] || 0) + n;
            }
          };

          if (stepDef?.do?.type === "choose" && message.pick && Array.isArray(stepDef.do.options)) {
            const opt = stepDef.do.options.find((o) => o.id === message.pick);
            addStanding(opt?.standing);
          }
          addStanding(stepDef?.standing);
          addStanding(def?.reward?.standing);
          if (Object.keys(standingMap).length === 0) {
            standingMap[primaryFaction] = 40;
          }

          for (const [team, pts] of Object.entries(standingMap)) {
            rec.factions[team] = (Number(rec.factions[team]) || 0) + pts;
          }
          charFactions.set(charId, rec);
          saveMap("char-factions", charFactions);

          const primaryPts = standingMap[primaryFaction] ?? Object.values(standingMap)[0] ?? 40;
          ws.send(JSON.stringify({
            t: "faction",
            op: "credit",
            faction: primaryFaction,
            total: rec.factions[primaryFaction] ?? 0,
            points: primaryPts,
            mission: String(message.mission),
          }));
          for (const [team, pts] of Object.entries(standingMap)) {
            if (team === primaryFaction) continue;
            ws.send(JSON.stringify({
              t: "faction",
              op: "credit",
              faction: team,
              total: rec.factions[team] ?? 0,
              points: pts,
              why: def?.title || String(message.mission),
            }));
          }
          return;
        }

        if (op === "join" || message.faction) {
          const team = String(message.faction || "rangers");
          if (message.standing !== undefined) {
            rec.factions[team] = Number(message.standing);
          } else if (rec.factions[team] === undefined) {
            rec.factions[team] = 100;
          }
          charFactions.set(charId, rec);
          saveMap("char-factions", charFactions);
          if (op === "join") {
            ws.send(JSON.stringify({ t: "faction", op: "back", faction: team, total: rec.factions[team] }));
            return;
          }
        }

        if (op === "intel") {
          ws.send(JSON.stringify({ t: "faction", op: "intel", species: Number(message.species) || 0, wild: false }));
          return;
        }

        ws.send(JSON.stringify({
          t: "faction",
          op: "standing",
          list: Object.entries(rec.factions),
          codes: rec.codes,
          left: rec.left,
        }));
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
        const record = maskKits.get(charId) ?? { list: [], worn: null, at: 0 };
        if (message.op === "kits") {
          ws.send(JSON.stringify({ t: "mask", op: "kits", list: record.list, worn: record.worn, at: record.at }));
          return;
        }
        if (message.op === "make") {
          const kitCost = 1500;
          const saveKey = `${charId}:MAIN`;
          const save = saves.get(saveKey);
          const money = Number(save?.data?.progress?.money ?? Infinity);
          if (Number.isFinite(money) && money < kitCost) {
            ws.send(JSON.stringify({ t: "refused", of: "mask", why: "money", text: "Not enough money for a disguise kit." }));
            return;
          }
          const rev = (save?.rev ?? 0) + 1;
          if (save?.data) {
            const nextData = structuredClone(save.data);
            nextData.progress = nextData.progress && typeof nextData.progress === "object" ? nextData.progress : {};
            nextData.progress.money = money - kitCost;
            saves.set(saveKey, { ...save, data: nextData, rev, savedAt: Date.now() });
            saveMap("saves", saves);
          }
          const kit = {
            id: crypto.randomBytes(6).toString("hex"),
            alias: String(message.alias || "Agent").slice(0, 24),
            look: message.look || {},
            by: message.shop || message.counter || "salon",
            burnt: false,
          };
          record.list = [...record.list.slice(-7), kit];
          record.at = Date.now();
          maskKits.set(charId, record);
          saveMap("mask-kits", maskKits);
          ws.send(JSON.stringify({
            t: "settled",
            id: `mask_${Date.now()}`,
            why: "mask:make",
            delta: { money: -kitCost },
            rev: save ? rev : Date.now(),
            quiet: true,
          }));
          ws.send(JSON.stringify({ t: "mask", op: "made", kit }));
          return;
        }
        if (message.op === "wear") {
          const kit = record.list.find((k) => k.id === message.kit && !k.burnt);
          if (!kit) {
            ws.send(JSON.stringify({ t: "refused", of: "mask", why: "missing", text: "That disguise kit is not available." }));
            return;
          }
          record.worn = kit.id;
          record.at = Date.now();
          maskKits.set(charId, record);
          saveMap("mask-kits", maskKits);
          const player = room.get(id);
          if (player) player.look = kit.look;
          for (const [otherId, other] of room) {
            if (otherId !== id && other.ws.readyState === WebSocket.OPEN) {
              other.ws.send(JSON.stringify({ t: "roster", upd: [{ id, name: kit.alias, look: kit.look, mask: 1 }] }));
            }
          }
          ws.send(JSON.stringify({ t: "mask", op: "change", ms: 0, worn: kit.id, look: kit.look }));
          return;
        }
        if (message.op === "off") {
          record.worn = null;
          record.at = Date.now();
          maskKits.set(charId, record);
          saveMap("mask-kits", maskKits);
          const saveLook = saves.get(`${charId}:MAIN`)?.data?.look ?? char?.look ?? null;
          const player = room.get(id);
          if (player && saveLook) player.look = saveLook;
          for (const [otherId, other] of room) {
            if (otherId !== id && other.ws.readyState === WebSocket.OPEN) {
              other.ws.send(JSON.stringify({ t: "roster", upd: [{ id, name: char.name, ...(saveLook ? { look: saveLook } : {}), mask: 0 }] }));
            }
          }
          ws.send(JSON.stringify({ t: "mask", op: "change", ms: 0, worn: null, look: saveLook }));
          return;
        }
        ws.send(JSON.stringify({ t: "mask", op: "change", ms: 0, worn: record.worn ?? null, ...message }));
        return;
      }

      if (type === "work") {
        ws.send(JSON.stringify({ t: "work", ok: true, op: message.op || "list", jobs: [], ...message }));
        return;
      }

      if (type === "snag") {
        const state = snagState.get(charId) ?? { back: [], held: [], hq: [], haul: 0 };
        if (message.op === "collect") {
          ws.send(JSON.stringify({ t: "snag", op: "collected", back: state.back, held: state.held, hq: state.hq }));
          return;
        }
        if (message.op === "rescue" && message.uid) {
          state.held = state.held.filter((entry) => entry?.uid !== message.uid);
          snagState.set(charId, state);
          saveMap("snag-state", snagState);
          ws.send(JSON.stringify({ t: "snag", op: "rescued", uid: message.uid, ok: true, text: "Rescued!" }));
          return;
        }
        if (message.op === "turnin" && message.uid) {
          const sold = 1200;
          state.haul = Number(state.haul ?? 0) + sold;
          snagState.set(charId, state);
          saveMap("snag-state", snagState);
          const mailKey = charId;
          const pending = mailQueue.get(mailKey) ?? [];
          pending.push({
            id: `snag_turnin_${Date.now()}`,
            why: "Snag turn-in reward",
            delta: { money: sold },
          });
          mailQueue.set(mailKey, pending);
          saveMap("mail-queue", mailQueue);
          ws.send(JSON.stringify({
            t: "settled",
            id: `st_snag_${Date.now()}`,
            why: "snag:turnin",
            delta: { take: [{ uid: message.uid }] },
            rev: Math.max(Number(message.rev ?? 0), Number(saves.get(`${charId}:MAIN`)?.rev ?? 0)) + 1,
            quiet: true,
          }));
          ws.send(JSON.stringify({ t: "snag", op: "turnedin", ok: true, uid: message.uid, sold, have: state.haul, need: 10000 }));
          return;
        }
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
        const stake = Math.max(1, Math.min(100000, Math.floor(Number(message.stake || 0))));
        const saveKey = `${charId}:MAIN`;
        const save = saves.get(saveKey);
        const money = Number(save?.data?.progress?.money ?? Infinity);
        if (!Number.isFinite(stake) || stake <= 0 || (Number.isFinite(money) && money < stake)) {
          ws.send(JSON.stringify({ t: "refused", of: "bet", why: "money", text: "Invalid stake or insufficient funds." }));
          return;
        }
        const rev = (save?.rev ?? 0) + 1;
        if (save?.data) {
          const nextData = structuredClone(save.data);
          nextData.progress = nextData.progress && typeof nextData.progress === "object" ? nextData.progress : {};
          nextData.progress.money = money - stake;
          saves.set(saveKey, { ...save, data: nextData, rev, savedAt: Date.now() });
          saveMap("saves", saves);
        }
        ws.send(JSON.stringify({
          t: "settled",
          id: `st_bet_${Date.now()}`,
          why: "bet",
          delta: { money: -stake },
          rev: save ? rev : Date.now(),
          quiet: true,
        }));
        return;
      }

      if (type === "collector") {
        if (message.op === "sell" && message.ref) {
          const ref = message.ref;
          const saveKey = `${charId}:MAIN`;
          const save = saves.get(saveKey);
          const price = Math.max(0, Math.min(1_000_000, Math.floor(Number(message.price ?? 0))));
          if (save?.data) {
            const listKey = ref.from === "party" ? "party" : "box";
            const nextData = structuredClone(save.data);
            const list = Array.isArray(nextData[listKey]) ? nextData[listKey] : [];
            const idx = ref.uid ? list.findIndex((m) => m?.uid === ref.uid) : (Number.isInteger(ref.i) ? ref.i : -1);
            if (idx === -1 || (listKey === "party" && list.length <= 1)) {
              ws.send(JSON.stringify({ t: "refused", of: "collector", why: "missing", text: "That Pokémon cannot be sold." }));
              return;
            }
            list.splice(idx, 1);
            nextData.progress = nextData.progress && typeof nextData.progress === "object" ? nextData.progress : {};
            nextData.progress.money = Number(nextData.progress.money ?? 0) + price;
            const rev = Math.max(Number(message.rev ?? 0), Number(save.rev ?? 0)) + 1;
            saves.set(saveKey, { ...save, data: nextData, rev, savedAt: Date.now() });
            saveMap("saves", saves);
            ws.send(JSON.stringify({
              t: "settled",
              id: `st_collector_${Date.now()}`,
              why: "collector",
              delta: { take: [{ from: listKey, uid: ref.uid, i: idx }], money: price },
              rev,
            }));
            return;
          }
          ws.send(JSON.stringify({
            t: "settled",
            id: `st_collector_${Date.now()}`,
            why: "collector",
            delta: { take: [ref], money: price },
            rev: Number(message.rev ?? 0) + 1,
          }));
          return;
        }
        ws.send(JSON.stringify({ t: "refused", of: "collector", why: "unknown", text: "Unknown collector request." }));
        return;
      }

      if (type === "w") {
        if (message.op === "take" || message.op === "mine") {
          handleWorldItemPickup(ctx, message);
          return;
        }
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
        const targetId = String(message.id ?? "");
        const targetPlayer = room.get(message.id) ?? room.get(Number(message.id)) ?? room.get(targetId)
          ?? [...room.values()].find(p => p.char?.id === targetId || p.char?.name === targetId || p.charId === targetId || p.name === targetId)
          ?? null;
        const targetCharId = targetPlayer?.char?.id || targetPlayer?.charId || null;
        const targetChar = targetCharId
          ? (characters.get(targetCharId) ?? targetPlayer?.char ?? null)
          : ([...characters.values()].find(c => c.id === targetId || c.name === targetId) || null);
        const resolvedCharId = targetCharId || targetChar?.id || null;
        const ownerName = targetPlayer?.char?.name || targetPlayer?.name || targetChar?.name || "Trainer";
        const slot = Number.isInteger(Number(message.slot)) ? Number(message.slot) : 0;
        const dex = Number(message.dex) || 0;
        const saveRecord = resolvedCharId ? (saves.get(`${resolvedCharId}:MAIN`) ?? saves.get(resolvedCharId)) : null;
        const savedParty = Array.isArray(saveRecord?.data?.party) ? saveRecord.data.party : null;
        let rec = savedParty?.[slot] ?? null;
        if (dex > 0 && savedParty && Number(rec?.national) !== dex) {
          const byDex = savedParty.find(m => m && Number(m.national) === dex);
          if (byDex) rec = byDex;
        }
        const liveParty = Array.isArray(targetPlayer?.party)
          ? targetPlayer.party
          : (Array.isArray(targetPlayer?.state?.party) ? targetPlayer.state.party : null);
        if (!rec && liveParty) {
          let tuple = liveParty[slot];
          if (dex > 0 && (!Array.isArray(tuple) || Number(tuple[0]) !== dex)) {
            tuple = liveParty.find(p => Array.isArray(p) && Number(p[0]) === dex) ?? tuple;
          }
          if (Array.isArray(tuple) && Number(tuple[0]) > 0) {
            rec = { national: Number(tuple[0]), level: Number(tuple[1]) || 1, shiny: Number(tuple[2] ?? 0) };
          }
          // Also try to inherit tier/size from the saved record if the live party
          // tuple is compact (lacks tier/size) and a save record exists for this char
          if (rec && saveRecord && (!rec.tier || !rec.size)) {
            const savedParty = Array.isArray(saveRecord.data?.party) ? saveRecord.data.party : [];
            const savedTuple = savedParty?.[slot];
            if (Array.isArray(savedTuple) && Number(savedTuple[0]) === rec.national) {
              rec = { ...rec, tier: Number(savedTuple.tier ?? 0), size: Number(savedTuple.size ?? 1) };
            }
          }
        }
        if (rec) {
          rec = { ...rec, tier: Number(rec.tier ?? 0), size: Number(rec.size ?? 1) };
        }
        ws.send(JSON.stringify({ t: "peek", id: message.id, ok: Boolean(rec), rec: rec || null, owner: ownerName }));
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


      if (type === "place") {
        const player = room.get(id);
        const newPlace = String(message.place || "");
        const wasJoined = !!player?.joined;
        if (player) {
          player.joined = true;
          player.place = newPlace;
          if (message.a) player.lastA = message.a;
        }
        const pty = findActiveParty(id);
        if (pty) {
          const mem = pty.members.find(m => m.id === id);
          if (mem) {
            mem.place = newPlace;
            if (Array.isArray(message.a)) mem.at = [message.a[0], message.a[2] ?? message.a[1]];
          }
          broadcastPartyState(pty);
          syncPartyHost(pty, { room, reason: "place-change" });
        }
        for (const [otherId, other] of room) {
          if (otherId !== id && other.char && other.ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ t: "met", user: other.char.user, name: other.char.name, again: true }));
            other.ws.send(JSON.stringify({ t: "met", user: account.username, name: char.name, again: true }));
          }
        }
        const rosterUpdate = JSON.stringify(wasJoined ? {
          t: "roster",
          upd: [{
            id,
            place: newPlace,
            look: player?.look ?? player?.state?.look ?? char?.look ?? null,
            party: normalizePartyList(player?.party ?? player?.state?.party),
            ...(player?.lg ? { lg: player.lg } : {}),
          }],
        } : {
          t: "roster",
          add: [buildRosterPlayerEntry(id, player, {
            charId,
            name: char.name,
            user: account.username,
            place: newPlace,
          })],
        });
        const poseUpdate = message.a ? JSON.stringify({
          t: "f",
          p: [{
            ...(player?.lastFrame ?? {}),
            id,
            a: message.a,
            m: player?.lastM ?? null,
            ts: normalizeFrameTs(player),
          }],
        }) : null;
        for (const [otherId, other] of room) {
          if (otherId !== id && other.ws.readyState === WebSocket.OPEN) {
            other.ws.send(rosterUpdate);
            if (poseUpdate) other.ws.send(poseUpdate);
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

      if (type === "held-state" || (type === "held" && typeof message.on === "boolean")) {
        const player = room.get(id);
        if (player) player.held = message.on;
        return;
      }

      if (type === "claim") {
        const userKey = account.username.toLowerCase();
        const charMsgs = mailQueue.get(charId) ?? [];
        const userMsgs = mailQueue.get(`user:${userKey}`) ?? [];
        const pending = [...charMsgs, ...userMsgs];
        const baseRev = Number(message.rev) || 1;
        if (pending.length === 0) {
          ws.send(JSON.stringify({ t: "settled", id: charId, why: "claim", delta: 0, rev: baseRev, quiet: true }));
          return;
        }
        mailQueue.delete(charId);
        mailQueue.delete(`user:${userKey}`);
        saveMap("mail-queue", mailQueue);
        pending.forEach((m, idx) => {
          ws.send(JSON.stringify({
            t: "settled",
            id: m.id || `mail_${Date.now()}_${idx}`,
            why: m.why || "mail",
            delta: m.delta || {},
            rev: baseRev + idx + 1,
            mail: true,
          }));
        });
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

      // ----- Party Co-op Alpha Hunt -----
      if (type === "coop") {
        const op = message.op;

        // Start a party alpha hunt: {t:"coop", op:"start", national, name, x, z}
        if (op === "start") {
          const party = findActiveParty(id);
          if (!party || party.members.length < 2) {
            ws.send(JSON.stringify({ t: "coop", op: "err", text: "You need to be in a party of at least 2 to start a co-op hunt!" }));
            return;
          }
          const national = Math.max(1, Math.min(493, Number(message.national) || 1));
          const partySize = Math.min(party.members.length, 8);
          const maxHp = 100 + (partySize - 1) * 50;
          const huntId = `ah_${nextAlphaId++}_${Date.now().toString(36)}`;
          const memberCharIds = new Set(party.members.map(m => m.charId).filter(Boolean));
          memberCharIds.add(charId);          const hunt = {
            id: huntId,
            national,
            name: message.name || `Wild Pokémon #${national}`,
            place: currentRegion,
            hp: maxHp,
            maxHp,
            partyId: party.id,
            members: memberCharIds,
            loot: alphaLootFor(national),
            startedAt: Date.now(),
          };
          activeAlphaHunts.set(huntId, hunt);
          setTimeout(() => activeAlphaHunts.delete(huntId), 600_000);
          const startPkt = JSON.stringify({ t: "coop", op: "hunt", id: huntId, national, name: hunt.name, hp: maxHp, maxHp, by: char.name });
          sendToAlphaMembers(hunt, startPkt);
          return;
        }

        // Hit the alpha: {t:"coop", op:"hit", id, dmg}
        if (op === "hit") {
          const hunt = activeAlphaHunts.get(String(message.id || ""));
          if (!hunt) { ws.send(JSON.stringify({ t: "coop", op: "err", text: "No active hunt found." })); return; }
          if (!hunt.members.has(charId)) return;
          const rawDmg = Math.max(0, Number(message.dmg) || 10);
          const dmg = Math.min(rawDmg, Math.ceil(hunt.maxHp * 0.3));
          hunt.hp = Math.max(0, hunt.hp - dmg);
          sendToAlphaMembers(hunt, JSON.stringify({ t: "coop", op: "hp", id: hunt.id, hp: hunt.hp, maxHp: hunt.maxHp, by: char.name, dmg }));
          if (hunt.hp <= 0) {
            // 1. Grant real items into every member's save file
            grantCoopLoot(hunt);
            // 2. Notify all members of the win + what they received
            sendToAlphaMembers(hunt, JSON.stringify({ t: "coop", op: "loot", id: hunt.id, national: hunt.national, name: hunt.name, items: hunt.loot }));
            activeAlphaHunts.delete(hunt.id);
          }
          return;
        }

        // Cancel a hunt: {t:"coop", op:"cancel", id}
        if (op === "cancel") {
          const hunt = activeAlphaHunts.get(String(message.id || ""));
          if (hunt && hunt.members.has(charId)) {
            activeAlphaHunts.delete(hunt.id);
            sendToAlphaMembers(hunt, JSON.stringify({ t: "coop", op: "cancel", id: hunt.id }));
          }
          return;
        }

        // List active hunts: {t:"coop", op:"list"}
        if (op === "list") {
          const party = findActiveParty(id);
          const hunts = [];
          for (const h of activeAlphaHunts.values()) {
            if (party && h.partyId === party.id) hunts.push({ id: h.id, national: h.national, name: h.name, hp: h.hp, maxHp: h.maxHp });
          }
          ws.send(JSON.stringify({ t: "coop", op: "list", hunts }));
          return;
        }

        return;
      }

      if (type === "boss") {
        handleBossMessage(ctx, message);
        return;
      }

      if (type === "raid") {
        handleRaidMessage(ctx, message);
        return;
      }

      if (type === "toggles") {
        const off = Array.isArray(message.off) ? message.off : [];
        ws.send(JSON.stringify({ t: "toggles", off, n: message.n }));
        return;
      }

      if (type === "country") {
        const userRecord = users.get(account.username.toLowerCase());
        if (userRecord) {
          if (typeof message.cc === "string" && message.cc) userRecord.country = message.cc;
          else delete userRecord.country;
          saveMap("users", users);
        }
        return;
      }

      if (type === "flair") {
        const userRecord = users.get(account.username.toLowerCase());
        if (userRecord) {
          if (typeof message.fl === "string" && message.fl) userRecord.flair = message.fl;
          else delete userRecord.flair;
          saveMap("users", users);
        }
        return;
      }

      if (type === "gemblem") {
        const gEntry = guilds.get(charId);
        const currentGuildName = typeof gEntry?.guild === "object" ? gEntry?.guild?.name : gEntry?.guild;
        if (!currentGuildName) {
          ws.send(JSON.stringify({ t: "gemblem", why: "You are not in a guild." }));
          return;
        }
        const isLeader = gEntry.role === "Leader" || gEntry.role === "leader" || gEntry.leader === true || gEntry.guild?.leads === true;
        if (!isLeader) {
          ws.send(JSON.stringify({ t: "gemblem", why: "Only the guild leader can change the emblem." }));
          return;
        }
        const emblem = message.e || null;
        for (const [cId, entry] of guilds.entries()) {
          const entryGName = typeof entry?.guild === "object" ? entry?.guild?.name : entry?.guild;
          if (entryGName && entryGName.toLowerCase() === currentGuildName.toLowerCase()) {
            if (emblem) entry.emblem = emblem;
            else delete entry.emblem;
          }
        }
        saveMap("guilds", guilds);
        ws.send(JSON.stringify({ t: "gemblem" }));
        return;
      }

      if (type === "harvest") {
        const op = message.op;
        if (op === "give") {
          const items = message.items && typeof message.items === "object" ? message.items : {};
          let pts = 0;
          for (const count of Object.values(items)) {
            const n = Math.max(0, Math.floor(Number(count) || 0));
            pts += n * 5;
          }
          const driveKey = currentRegion || "global";
          const drive = harvestDrives.get(driveKey) ?? { id: driveKey, total: 0, goal: 500, scores: {} };
          drive.total = (drive.total || 0) + pts;
          drive.scores = drive.scores && typeof drive.scores === "object" ? drive.scores : {};
          drive.scores[charId] = (drive.scores[charId] || 0) + pts;
          harvestDrives.set(driveKey, drive);
          saveMap("harvest-drives", harvestDrives);
          ws.send(JSON.stringify({ t: "harvest", op: "given", pts }));
          broadcastToRoom(currentRegion, { t: "harvest", op: "drive", drive });
          return;
        }
        const drive = harvestDrives.get(currentRegion || "global") ?? null;
        ws.send(JSON.stringify({ t: "harvest", op: "drive", drive }));
        return;
      }

      if (type === "tourney") {
        const op = message.op;
        if (op === "host") {
          const name = String(message.name ?? "").trim().slice(0, 32);
          if (!name) {
            ws.send(JSON.stringify({ t: "tourney", op: "no", text: "Enter a tournament name." }));
            return;
          }
          const newId = "t_" + crypto.randomBytes(5).toString("hex");
          const fee = Math.max(0, Number(message.fee) || 0);
          const cap = Math.max(2, Math.min(64, Number(message.cap) || 8));
          const start = Number(message.start) || (Date.now() + 600_000);
          const created = {
            id: newId,
            name,
            cup: "open",
            format: String(message.format || "singles"),
            fee,
            cap,
            start,
            state: "open",
            host: charId,
            hostName: char?.name || account.username,
            pw: typeof message.pw === "string" && message.pw ? message.pw.slice(0, 16) : undefined,
            entries: [charId],
          };
          tourneys.set(newId, created);
          saveMap("tourneys", tourneys);
          ws.send(JSON.stringify({
            t: "tourney",
            op: "open",
            card: {
              id: created.id,
              name: created.name,
              cup: created.cup,
              format: created.format,
              fee: created.fee,
              cap: created.cap,
              state: created.state,
              start: created.start,
              entries: created.entries.length,
              mine: true,
              host: true,
            },
          }));
          return;
        }
        const tid = String(message.id ?? "");
        const t = tourneys.get(tid);
        if (!t) {
          ws.send(JSON.stringify({ t: "tourney", op: "no", text: "Tournament not found." }));
          return;
        }
        t.entries = Array.isArray(t.entries) ? t.entries : [];
        if (op === "remove") {
          if (t.host && t.host !== charId) {
            ws.send(JSON.stringify({ t: "tourney", op: "no", text: "Only the host can remove entrants." }));
            return;
          }
          const targetUser = String(message.user ?? "").toLowerCase();
          t.entries = t.entries.filter((e) => {
            const c = characters.get(e);
            return e !== message.user && c?.user?.toLowerCase() !== targetUser && c?.name?.toLowerCase() !== targetUser;
          });
          tourneys.set(tid, t);
          saveMap("tourneys", tourneys);
          ws.send(JSON.stringify({ t: "tourney", op: "done", id: tid }));
          return;
        }
        if (op === "start") {
          if (t.host && t.host !== charId) {
            ws.send(JSON.stringify({ t: "tourney", op: "no", text: "Only the host can start the tournament." }));
            return;
          }
          t.state = "active";
          tourneys.set(tid, t);
          saveMap("tourneys", tourneys);
          ws.send(JSON.stringify({ t: "tourney", op: "on", id: tid }));
          return;
        }
        if (op === "cancel") {
          if (t.host && t.host !== charId) {
            ws.send(JSON.stringify({ t: "tourney", op: "no", text: "Only the host can cancel the tournament." }));
            return;
          }
          tourneys.delete(tid);
          saveMap("tourneys", tourneys);
          ws.send(JSON.stringify({ t: "tourney", op: "done", id: tid }));
          return;
        }
        if (t.state && t.state !== "open") {
          ws.send(JSON.stringify({ t: "tourney", op: "no", text: "Tournament is not open." }));
          return;
        }
        if (op === "enter") {
          if (!t.entries.includes(charId)) {
            t.entries.push(charId);
            tourneys.set(tid, t);
            saveMap("tourneys", tourneys);
          }
          ws.send(JSON.stringify({
            t: "tourney",
            op: "in",
            card: {
              id: t.id,
              cup: t.cup || "poke",
              format: t.format || "singles",
              state: t.state || "open",
              start: t.start || Date.now() + 3600000,
              entries: t.entries.length,
              mine: true,
            },
          }));
          return;
        }
        if (op === "leave") {
          t.entries = t.entries.filter((e) => e !== charId);
          tourneys.set(tid, t);
          saveMap("tourneys", tourneys);
          ws.send(JSON.stringify({
            t: "tourney",
            op: "out",
            card: {
              id: t.id,
              cup: t.cup || "poke",
              format: t.format || "singles",
              state: t.state || "open",
              start: t.start || Date.now() + 3600000,
              entries: t.entries.length,
              mine: false,
            },
          }));
          return;
        }
        ws.send(JSON.stringify({ t: "tourney", op: "no", text: "Unknown tournament action." }));
        return;
      }

      if (type === "down") {
        const op = String(message.op || "");
        const now = Date.now();
        const sendRoomDown = (payload) => {
          const pkt = JSON.stringify(payload);
          for (const [, other] of room) {
            if (other.ws.readyState === WebSocket.OPEN) other.ws.send(pkt);
          }
        };
        if (op === "fell") {
          const player = room.get(id);
          const ms = 60_000;
          if (player) {
            player.downUntil = now + ms;
            player.downHelpMs = 0;
            player.downHelpAt = 0;
            player.downHelper = null;
          }
          sendRoomDown({ t: "down", op: "fell", id, ms });
          return;
        }
        if (op === "help") {
          const target = room.get(message.id) ?? room.get(Number(message.id)) ?? room.get(String(message.id || ""));
          if (target && target.downUntil) {
            // Count elapsed time since last help tick, regardless of who is helping.
            // This fixes the bar stalling when helper changes or on the very first tick.
            const elapsed = target.downHelpAt && (now - target.downHelpAt) <= 800
              ? (now - target.downHelpAt)
              : 0;
            // If helper changed, keep accumulated progress (don't reset).
            target.downHelpMs = (target.downHelpMs || 0) + elapsed;
            target.downHelper = id;
            target.downHelpAt = now;
            if (elapsed > 0) target.downUntil += elapsed;
            if (target.downHelpMs >= 5000) {
              delete target.downUntil;
              delete target.downHelpMs;
              delete target.downHelpAt;
              delete target.downHelper;
              sendRoomDown({ t: "down", op: "up", id: target.id, by: id, how: "help" });
            } else {
              sendRoomDown({ t: "down", op: "help", id: target.id, by: id, ms: target.downHelpMs });
            }
          }
          return;
        }
        if (op === "heal") {
          const target = room.get(message.id) ?? room.get(Number(message.id)) ?? room.get(String(message.id || ""));
          if (target) {
            delete target.downUntil;
            delete target.downHelpMs;
            delete target.downHelpAt;
            delete target.downHelper;
            sendRoomDown({ t: "down", op: "up", id: target.id, by: id, how: message.m || "heal" });
          }
          return;
        }
        if (op === "out") {
          const player = room.get(id);
          if (player) {
            delete player.downUntil;
            delete player.downHelpMs;
            delete player.downHelpAt;
            delete player.downHelper;
          }
          sendRoomDown({ t: "down", op: "gone", id });
          return;
        }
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
        if (message.op === "taggable") {
          const player = room.get(id);
          if (player) {
            player.tg = message.on ? 1 : 0;
            const updPkt = JSON.stringify({ t: "roster", upd: [{ id, tg: player.tg }] });
            for (const [otherId, other] of room) {
              if (otherId !== id && other.ws.readyState === WebSocket.OPEN) other.ws.send(updPkt);
            }
          }
        }
        ws.send(JSON.stringify({ t: "staff", ok: true, ...message }));
        return;
      }

      if (type === "tag") {
        const target = room.get(message.id);
        if (target?.tg) {
          target.tg = 0;
          const updPkt = JSON.stringify({ t: "roster", upd: [{ id: target.id, tg: 0 }] });
          const taggedPkt = JSON.stringify({
            t: "tagged",
            by: id,
            it: target.id,
            name: char?.name || account.username,
            user: account.username,
            hider: target.char?.name || target.char?.user || "Trainer",
          });
          for (const [, other] of room) {
            if (other.ws.readyState === WebSocket.OPEN) {
              if (other.id !== target.id) other.ws.send(updPkt);
              other.ws.send(taggedPkt);
            }
          }
        }
        return;
      }

      if (type === "race") {
        const boardKey = `race:${String(message.c || currentRegion)}`;
        if (message.op === "desk") {
          const rows = Array.isArray(boards.get(boardKey)?.rows) ? boards.get(boardKey).rows : [];
          ws.send(JSON.stringify({ t: "race", op: "desk", c: message.c, rows }));
          return;
        }
        if (message.op === "finish" && Number.isFinite(Number(message.ms))) {
          const existing = Array.isArray(boards.get(boardKey)?.rows) ? boards.get(boardKey).rows : [];
          const next = [...existing, { name: char?.name || "Trainer", user: account.username, ms: Number(message.ms), at: Date.now() }]
            .sort((a, b) => a.ms - b.ms)
            .slice(0, 20);
          boards.set(boardKey, { rows: next, at: Date.now() });
          saveMap("boards", boards);
        }
        for (const [otherId, other] of room) {
          if (otherId !== id && other.ws.readyState === WebSocket.OPEN) {
            other.ws.send(JSON.stringify({ ...message, id }));
          }
        }
        return;
      }

      if (type === "shift") {
        if (message.op === "take") {
          ws.send(JSON.stringify({ t: "shift", op: "no", text: "Shift gyms are not active on this local server." }));
          return;
        }
        ws.send(JSON.stringify({ t: "shift", op: "list", list: [] }));
        return;
      }

      if (type === "farm") {
        const op = message.op;
        const plotId = typeof message.plot === "string" ? message.plot : "";
        if (!plotId) {
          ws.send(JSON.stringify({ t: "farm", op: "no", text: "Invalid farm plot." }));
          return;
        }
        const { mine } = getRegionFarmCrops(currentRegion, charId);
        let regObj = farmPlots.get(currentRegion);
        if (!regObj || typeof regObj !== "object") {
          regObj = {};
          farmPlots.set(currentRegion, regObj);
        }

        if (op === "plant") {
          const berry = typeof message.berry === "string" ? message.berry : "";
          if (!berry) {
            ws.send(JSON.stringify({ t: "farm", op: "no", text: "Select a berry to plant." }));
            return;
          }
          if (regObj[plotId]) {
            ws.send(JSON.stringify({ t: "farm", op: "no", text: "That plot already has a berry." }));
            return;
          }
          if (mine >= 4) {
            ws.send(JSON.stringify({ t: "farm", op: "no", text: "You already have 4 berries growing." }));
            return;
          }
          const now = Date.now();
          const row = [plotId, berry, now, charId, char.name];
          regObj[plotId] = row;
          saveMap("farm", farmPlots);

          ws.send(JSON.stringify({
            t: "settled",
            id: "st_farm_plant_" + crypto.randomBytes(6).toString("hex"),
            delta: { items: { [berry]: -1 } },
            rev: Date.now(),
            why: "planted berry",
            quiet: true,
          }));
          ws.send(JSON.stringify({ t: "farm", op: "got", plot: plotId, berry, n: 0, mine: mine + 1 }));
          const plantBroadcast = JSON.stringify({ t: "farm", op: "crops", rows: [row] });
          for (const [, other] of room) {
            if (other.ws.readyState === WebSocket.OPEN) other.ws.send(plantBroadcast);
          }
          return;
        }

        if (op === "pick") {
          const row = regObj[plotId];
          if (!Array.isArray(row)) {
            ws.send(JSON.stringify({ t: "farm", op: "no", text: "Nothing is growing there." }));
            return;
          }
          const now = Date.now();
          const ripeAt = Number(row[2]) + FARM_RIPE_MS;
          if (now < ripeAt) {
            ws.send(JSON.stringify({ t: "farm", op: "no", text: "That berry isn't ripe yet." }));
            return;
          }
          if (now < ripeAt + FARM_KEPT_MS && row[3] !== charId) {
            ws.send(JSON.stringify({ t: "farm", op: "no", text: `That berry belongs to ${row[4]} for now.` }));
            return;
          }
          const berry = row[1];
          const wasMine = row[3] === charId;
          delete regObj[plotId];
          saveMap("farm", farmPlots);

          const yieldCount = 3 + Math.floor(Math.random() * 3);
          ws.send(JSON.stringify({
            t: "settled",
            id: "st_farm_pick_" + crypto.randomBytes(6).toString("hex"),
            delta: { items: { [berry]: yieldCount } },
            rev: Date.now(),
            why: "picked berry",
            quiet: true,
          }));
          ws.send(JSON.stringify({
            t: "farm",
            op: "got",
            plot: plotId,
            berry,
            n: yieldCount,
            mine: wasMine ? Math.max(0, mine - 1) : mine,
          }));
          const pickBroadcast = JSON.stringify({ t: "farm", op: "crops", gone: [plotId] });
          for (const [, other] of room) {
            if (other.ws.readyState === WebSocket.OPEN) other.ws.send(pickBroadcast);
          }
          return;
        }
        return;
      }
}

export function handleGameplay(ctx, message) {
  const type = message.t;
  if (!(type === "loot" || type === "mark" || type === "marks" || type === "door" || type === "lift" || type === "seat" || type === "edit" || type === "art" || type === "turf" || type === "heed" || type === "pvp" || type === "aggr" || type === "fc" || type === "ct" || type === "gym" || type === "call" || type === "wev" || type === "roamers" || type === "herds" || type === "baits" || type === "tw" || type === "fa" || type === "info" || type === "duty" || type === "care" || type === "table" || type === "fire" || type === "snack" || type === "cook" || type === "faction" || type === "codename" || type === "mask" || type === "work" || type === "snag" || type === "bet" || type === "collector" || type === "w" || type === "hallwant" || type === "nf" || type === "peek" || type === "aboard" || type === "road" || type === "exhibit" || type === "place" || type === "active" || type === "held-state" || type === "held" || type === "claim" || type === "pf" || type === "safety" || type === "fr" || type === "reload" || type === "boss" || type === "raid" || type === "toggles" || type === "country" || type === "flair" || type === "gemblem" || type === "harvest" || type === "farm" || type === "tourney" || type === "down" || type === "staff" || type === "tag" || type === "race" || type === "shift" || type === "coop")) return false;
  processGameplay(ctx, message);
  return true;
}
