import crypto from "node:crypto";
import { WebSocket } from "ws";
import { tokens, users, characters, charQuests, charFactions, activeTrades, activeDuels, activeParties, activeNpcLocks, staffServerCaps, formatQuestList, formatQuestUnlocks, rooms, liftStates, friends, stalls } from "../state.js";
import { roomFor, broadcastPartyState, findActiveTrade, findActiveDuel, findActiveParty, presenceSockets, notifyPlayer } from "../rooms.js";
import { extractWsToken, getUserRoles, getWeather } from "../utils.js";
import { getPlayerInitialMarks, getActiveDigSites, getActiveRegionPiles, getRegionFarmCrops } from "../dig.js";
import { handleWebSocketMessage } from "./handlers.js";
import { decodeWireMessage, createWireMemory } from "./wire.js";
import { grantCompletedQuestRewards } from "./quest-rewards.js";
import { handleChatSocket } from "./chat-socket.js";
import { releasePlayerGymLines } from "./gameplay.js";
import { buildHomeDoorsList, buildHomeMarketPacket, buildHomeMineLeases, sendHomeJobs, sendRoomHomeState } from "./homes.js";
import { getClientBuildInfo } from "../routes/world.js";
import { root } from "../config.js";
import { isMaintenanceActive } from "../maintenance-mode.js";
import { consumeJoinTicket } from "../join-tickets.js";
import { syncPartyHost } from "./party-host.js";

let nextPlayerId = 1;
const lineQueues = new Map();
let lastBroadcastBuildKey = null;
let releaseWatcherStarted = false;

function ensureReleaseWatcher() {
  if (releaseWatcherStarted) return;
  releaseWatcherStarted = true;
  const initial = getClientBuildInfo();
  lastBroadcastBuildKey = `${initial.version}:${initial.client}`;
  const timer = setInterval(() => {
    if (isMaintenanceActive(root)) return;
    const current = getClientBuildInfo();
    const nextKey = `${current.version}:${current.client}`;
    if (nextKey === lastBroadcastBuildKey) return;
    lastBroadcastBuildKey = nextKey;
    const packet = JSON.stringify({ t: "release", v: current.version, c: current.client });
    for (const room of rooms.values()) {
      for (const player of room.values()) {
        if (player?.ws?.readyState === WebSocket.OPEN) {
          player.ws.send(packet);
        }
      }
    }
  }, 5000);
  timer.unref?.();
}

function countOnlinePlayers() {
  let total = 0;
  for (const room of rooms.values()) {
    for (const player of room.values()) {
      if (player.joined && player.ws.readyState === WebSocket.OPEN) total++;
    }
  }
  return total;
}

function activeServerId() {
  return String(process.env.SERVER_ID ?? "local").slice(0, 40);
}

function isPriorityLane(username) {
  const roles = getUserRoles(username);
  return roles.some((role) => ["admin", "mod", "gm", "cm", "editor", "supporter"].includes(role));
}

function sendLinePositions(serverId) {
  const queue = lineQueues.get(serverId);
  if (!queue?.length) return;
  for (let idx = 0; idx < queue.length; idx++) {
    const entry = queue[idx];
    if (entry.ws.readyState === WebSocket.OPEN) {
      entry.ws.send(JSON.stringify({ pos: idx + 1, lane: entry.lane }));
    }
  }
}

export function advanceLineQueues(serverId = activeServerId()) {
  const queue = lineQueues.get(serverId);
  if (!queue?.length) return;
  const cap = Number(staffServerCaps.get(serverId) ?? staffServerCaps.get("am") ?? 0);
  let online = countOnlinePlayers();
  while (queue.length > 0 && (cap <= 0 || online < cap)) {
    const next = queue.shift();
    if (!next || next.ws.readyState !== WebSocket.OPEN) continue;
    next.ws.send(JSON.stringify({ t: "go" }));
    online++;
  }
  sendLinePositions(serverId);
  if (queue.length === 0) lineQueues.delete(serverId);
}

export function setupWebSocket(server, wss) {
  ensureReleaseWatcher();
  server.on("upgrade", (req, socket, head) => {
    if (isMaintenanceActive(root)) {
      console.warn("[WS CONNECT DEBUG] rejected upgrade during maintenance", {
        path: req.url?.split("?")[0],
      });
      socket.write("HTTP/1.1 503 Service Unavailable\r\nRetry-After: 10\r\nConnection: close\r\n\r\n");
      socket.destroy();
      return;
    }
    const url = new URL(req.url, `http://${req.headers.host ?? "localhost"}`);
    if (
      !url.pathname.startsWith("/ws")
      && url.pathname !== "/api/presence"
      && url.pathname !== "/api/chat/socket"
      && url.pathname !== "/api/line"
    ) {
      console.warn("[WS CONNECT DEBUG] rejected unsupported upgrade path", {
        path: url.pathname,
      });
      socket.destroy();
      return;
    }
    wss.handleUpgrade(req, socket, head, (ws) => wss.emit("connection", ws, req, url));
  });

  wss.on("connection", (ws, req, url) => {
    const ticket = url.searchParams.get("ticket");
    const ticketToken = consumeJoinTicket(ticket, url.pathname);
    const legacyToken = extractWsToken(req);
    const joinToken = ticketToken ?? legacyToken;
    console.info("[WS CONNECT DEBUG] upgraded", {
      path: url.pathname,
      ticketPresented: !!ticket,
      ticketAccepted: !!ticketToken,
      legacyTokenPresented: !!legacyToken,
      region: url.searchParams.get("region"),
      channel: url.searchParams.get("n"),
    });
    if (url.pathname === "/api/chat/socket") {
      handleChatSocket(ws, url, joinToken);
      return;
    }
    if (url.pathname === "/api/line") {
      const account = tokens.get(joinToken);
      if (!account) {
        ws.close(4005, "SignedOut");
        return;
      }
      const serverId = url.searchParams.get("server") || activeServerId();
      const lane = isPriorityLane(account.username) ? "s" : "f";
      const cap = Number(staffServerCaps.get(serverId) ?? staffServerCaps.get("am") ?? 0);
      const queue = lineQueues.get(serverId) ?? [];
      if (cap <= 0 || (countOnlinePlayers() < cap && queue.length === 0)) {
        ws.send(JSON.stringify({ t: "go" }));
        return;
      }
      const entry = { ws, user: account.username.toLowerCase(), lane };
      if (lane === "s") {
        const firstFree = queue.findIndex((item) => item.lane !== "s");
        if (firstFree === -1) queue.push(entry);
        else queue.splice(firstFree, 0, entry);
      } else {
        queue.push(entry);
      }
      lineQueues.set(serverId, queue);
      sendLinePositions(serverId);
      ws.on("close", () => {
        const current = lineQueues.get(serverId);
        if (!current) return;
        const idx = current.indexOf(entry);
        if (idx !== -1) current.splice(idx, 1);
        if (current.length === 0) lineQueues.delete(serverId);
        else sendLinePositions(serverId);
      });
      return;
    }
    if (url.pathname === "/api/presence") {
      const pCharId = url.searchParams.get("c") ?? "";
      const pAccount = tokens.get(joinToken);
      const pChar = characters.get(pCharId);
      const pWireMemory = createWireMemory();
      const entry = {
        ws,
        charId: pCharId,
        user: pAccount?.username ?? pChar?.user ?? "",
      };
      presenceSockets.add(entry);
      ws.on("message", (raw) => {
        const text = raw.toString();
        try {
          const message = text !== "ping" ? (text.startsWith("{") ? JSON.parse(text) : decodeWireMessage(raw, pWireMemory)) : null;
          if (!message) return;
          if (message.t === "state") {
            ws.send(JSON.stringify({ t: "presence-ok" }));
            if (message.region) {
              const place = String(message.region);
              ws.send(JSON.stringify({ t: "stalls", place, list: stalls.get(place) ?? [] }));
            }
          }
        } catch { }
      });
      ws.on("close", () => {
        presenceSockets.delete(entry);
      });
      ws.send(JSON.stringify({ t: "presence" }));
      return;
    }

    const charId = url.searchParams.get("c") ?? "";
    const region = url.searchParams.get("region") ?? "world-kanto";
    let channel = Number(url.searchParams.get("n") ?? 0);
    let eventId = url.searchParams.get("ev") ?? "";
    const token = joinToken;
    const account = tokens.get(token);
    const char = characters.get(charId);

    if (!account || !char || char.user !== account.username) {
      console.warn("[WS CONNECT DEBUG] world auth rejected", {
        hasAccount: !!account,
        hasCharacter: !!char,
        characterOwnedByAccount: !!account && char?.user === account.username,
        ticketAccepted: !!ticketToken,
        legacyTokenPresented: !!legacyToken,
      });
      ws.close(4005, "SignedOut");
      return;
    }

    console.info("[WS CONNECT DEBUG] world socket authenticated", {
      region,
      channel,
      event: eventId || null,
    });

    if (url.searchParams.get("seam") === "1") {
      const seamRoom = roomFor(region, channel, eventId);
      const add = [];
      const p = [];
      const seamWireMemory = createWireMemory();
      for (const [roomKey, regionRoom] of rooms) {
        if (!roomKey.startsWith(`${region}:`)) continue;
        for (const [playerId, player] of regionRoom) {
          if (player.char?.id === charId) continue;
          add.push({
            id: playerId,
            char: player.char?.id,
            name: player.char?.name,
            user: player.char?.user,
            place: player.place || region,
            look: player.look ?? player.state?.look ?? null,
            party: player.party ?? player.state?.party ?? null,
          });
          if (player.lastFrame) p.push(player.lastFrame);
          else if (player.lastA) p.push({ id: playerId, a: player.lastA, m: player.lastM ?? null });
        }
      }
      ws.send(JSON.stringify({ t: "sw", add, p }));
      ws.on("message", (raw) => {
        if (raw.toString() === "ping") ws.send("pong");
        else decodeWireMessage(raw, seamWireMemory);
      });
      return;
    }

    let currentRegion = region;
    let room = roomFor(currentRegion, channel, eventId);
    const id = nextPlayerId++;

    // Evict any existing active connection for the same character so a player never
    // appears twice in roster / on the map after a reconnect or page refresh.
    for (const [existingKey, existingRoom] of rooms) {
      for (const [oldId, oldPlayer] of existingRoom) {
        if (oldPlayer.char?.id === charId) {
          existingRoom.delete(oldId);
          const existingRegion = existingRoom.region || existingKey.split(":")[0];
          for (const [rKey, rMap] of rooms) {
            if (!rKey.startsWith(`${existingRegion}:`)) continue;
            for (const [, other] of rMap) {
              if (other.ws.readyState === WebSocket.OPEN) {
                other.ws.send(JSON.stringify({ t: "roster", del: [oldId], out: [oldId], o: [oldId] }));
                other.ws.send(JSON.stringify({ t: "f", o: [oldId] }));
              }
            }
          }
          if (oldPlayer.ws.readyState === WebSocket.OPEN) {
            try {
              oldPlayer.ws.send(JSON.stringify({ t: "taken", char: charId }));
              oldPlayer.ws.close(4000, "TakenElsewhere");
            } catch {}
          }
        }
      }
    }

    room.set(id, { id, ws, char, state: null });
    const worldWireMemory = createWireMemory();

    // Notify friends that this trainer came online
    const myFriends = friends.get(account.username) ?? friends.get(account.username.toLowerCase()) ?? [];
    for (const f of myFriends) {
      if (f?.state === "friend" && f.user && f.user.toLowerCase() !== account.username.toLowerCase()) {
        notifyPlayer(f.user, { t: "online", user: account.username, name: char.name });
      }
    }

    const ctx = {
      ws,
      req,
      url,
      charId,
      get channel() { return channel; },
      set channel(v) { channel = v; },
      get eventId() { return eventId; },
      set eventId(v) { eventId = v; },
      account,
      char,
      id,
      get currentRegion() { return currentRegion; },
      set currentRegion(v) { currentRegion = v; },
      get room() { return room; },
      set room(v) { room = v; },
    };

    const userRecord = users.get(account.username.toLowerCase());
    console.info("[WS CONNECT DEBUG] sending world welcome", {
      region: currentRegion,
      channel,
      event: eventId || null,
    });
    ws.send(JSON.stringify({
      t: "welcome",
      v: 7,
      you: id,
      char: charId,
      name: char.name,
      user: account.username,
      n: channel,
      cap: 120,
      region: currentRegion,
      in: 1,
      ho: 0,
      frames: 1,
      fe: 1,
      fm: 34,
      sw: 0,
      kept: 0,
      fights: 0,
      wilds: 0,
      rv: 0,
      bouts: 0,
      mask: 0,
      sky: getWeather(currentRegion),
      ...(userRecord?.flair ? { fl: userRecord.flair } : {}),
      ...(userRecord?.country ? { cc: userRecord.country } : {}),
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
        ti: charQuests.get(player.char?.id)?.wornTitle ?? null,
      })),
    }));

    ws.send(JSON.stringify({ t: "clock", now: Date.now() }));
    const buildInfo = getClientBuildInfo();
    ws.send(JSON.stringify({ t: "release", v: buildInfo.version, c: buildInfo.client }));
    ws.send(JSON.stringify({ t: "sky", sky: getWeather(currentRegion) }));
    ws.send(JSON.stringify({ t: "piles", place: currentRegion, list: getActiveRegionPiles(currentRegion) }));
    const initialDigSites = getActiveDigSites(currentRegion);
    if (initialDigSites.length > 0) {
      ws.send(JSON.stringify({ t: "dig", op: "sites", place: currentRegion, list: initialDigSites }));
    }
    const initialFarm = getRegionFarmCrops(currentRegion, char.id);
    ws.send(JSON.stringify({ t: "farm", op: "crops", all: true, rows: initialFarm.rows, mine: initialFarm.mine }));
    const nowDownMs = Date.now();
    const activeDowns = [...room.entries()]
      .filter(([otherId, p]) => otherId !== id && p.downUntil && p.downUntil > nowDownMs)
      .map(([otherId, p]) => [otherId, p.downUntil - nowDownMs]);
    if (activeDowns.length) {
      ws.send(JSON.stringify({ t: "down", op: "list", all: activeDowns }));
    }

    // Initial Housing & Quests synchronization
    ws.send(JSON.stringify({ t: "home", op: "doors", list: buildHomeDoorsList() }));
    for (const [car, liftState] of liftStates) {
      ws.send(JSON.stringify({ t: "lift", car, from: liftState.from, t0: liftState.t0, stops: liftState.stops }));
    }
    ws.send(JSON.stringify(buildHomeMarketPacket()));
    ws.send(JSON.stringify({ t: "home", op: "mine", leases: buildHomeMineLeases(charId) }));
    sendHomeJobs(ws, charId);
    sendRoomHomeState(ws, currentRegion);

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

    const factionRec = charFactions.get(charId);
    if (factionRec?.factions && typeof factionRec.factions === "object") {
      ws.send(JSON.stringify({
        t: "faction",
        op: "standing",
        list: Object.entries(factionRec.factions),
        codes: Array.isArray(factionRec.codes) ? factionRec.codes : [],
        left: Array.isArray(factionRec.left) ? factionRec.left : [],
      }));
    }
    grantCompletedQuestRewards(ctx);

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
      if (text.startsWith("{") || text === "[") {
        try {
          message = JSON.parse(text);
        } catch (err) {
          console.warn(`[WS PARSE ERROR] Invalid JSON from ${char?.name || account.username || id}:`, text.slice(0, 120));
          return;
        }
      } else {
        if (!worldWireMemory) return;
        message = decodeWireMessage(raw, worldWireMemory);
        if (!message) {
          console.warn(`[WS PARSE ERROR] Invalid binary frame from ${char?.name || account.username || id}`);
          return;
        }
      }

      if (message?.t === "join") {
        console.info("[WS CONNECT DEBUG] world join received", {
          region: currentRegion,
          channel,
          place: message.place ?? null,
        });
      }
      handleWebSocketMessage(ctx, message);
    });

    ws.on("close", (code, reason) => {
      console.info("[WS CONNECT DEBUG] world socket closed", {
        region: currentRegion,
        channel,
        code,
        reason: reason.toString(),
      });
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
        const wasLeader = activePty.leader === id;
        activePty.members = activePty.members.filter(m => m.id !== id);
        if (activePty.members.length === 0) {
          activeParties.delete(activePty.id);
          syncPartyHost(null, { room, reason: "disconnect", oldLeaderLeft: wasLeader, removedIds: [id] });
        } else {
          if (wasLeader) activePty.leader = activePty.members[0].id;
          broadcastPartyState(activePty);
          syncPartyHost(activePty, {
            room,
            reason: "disconnect",
            oldLeaderLeft: wasLeader,
            oldLeaderId: wasLeader ? id : null,
            removedIds: [id],
          });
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
      releasePlayerGymLines(id, room);
      advanceLineQueues();
      for (const [rKey, rMap] of rooms) {
        if (!rKey.startsWith(`${currentRegion}:`)) continue;
        for (const [, other] of rMap) {
          if (other.ws.readyState === WebSocket.OPEN) {
            other.ws.send(JSON.stringify({ t: "roster", del: [id], out: [id], o: [id] }));
            other.ws.send(JSON.stringify({ t: "f", o: [id] }));
          }
        }
      }
      const myFriendsOff = friends.get(account.username) ?? friends.get(account.username.toLowerCase()) ?? [];
      for (const f of myFriendsOff) {
        if (f?.state === "friend" && f.user && f.user.toLowerCase() !== account.username.toLowerCase()) {
          notifyPlayer(f.user, { t: "offline", user: account.username, name: char.name });
        }
      }
    });
  });
}
