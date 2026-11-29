import crypto from "node:crypto";
import { WebSocket } from "ws";
import { tokens, users, characters, homeLeases, charQuests, activeTrades, activeDuels, activeParties, activeNpcLocks, formatQuestList, formatQuestUnlocks, rooms } from "../state.js";
import { roomFor, broadcastPartyState, findActiveTrade, findActiveDuel, findActiveParty } from "../rooms.js";
import { getUserRoles, getWeather } from "../utils.js";
import { getPlayerInitialMarks, getActiveDigSites, getActiveRegionPiles, getRegionFarmCrops } from "../dig.js";
import { handleWebSocketMessage } from "./handlers.js";
import { grantCompletedQuestRewards } from "./quest-rewards.js";
import { stopPartySync } from "./party-sync.js";

let nextPlayerId = 1;

export function setupWebSocket(server, wss) {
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
    let channel = Number(url.searchParams.get("n") ?? 0);
    let eventId = url.searchParams.get("ev") ?? "";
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
    const id = nextPlayerId++;
    room.set(id, { id, ws, char, state: null });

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

    ctx.moveToChannel = (nextChannel, nextEventId = eventId) => {
      const parsedChannel = Number(nextChannel);
      const targetChannel = Number.isInteger(parsedChannel) ? parsedChannel : 0;
      const targetEventId = String(nextEventId || "");
      const nextRoom = roomFor(currentRegion, targetChannel, targetEventId);
      if (nextRoom === room) return false;
      const player = room.get(id);
      if (!player) return false;

      const departed = JSON.stringify({ t: "roster", del: [id], out: [id], o: [id] });
      for (const [otherId, other] of room) {
        if (otherId !== id && other.ws.readyState === WebSocket.OPEN) other.ws.send(departed);
      }
      room.delete(id);
      channel = targetChannel;
      eventId = targetEventId;
      room = nextRoom;
      room.set(id, player);

      const others = [...room.entries()].filter(([otherId]) => otherId !== id);
      ws.send(JSON.stringify({
        t: "roster",
        add: others.map(([otherId, other]) => ({
          id: otherId,
          char: other.char?.id,
          name: other.char?.name,
          user: other.char?.user,
          place: other.place || other.state?.place || currentRegion,
          look: other.state?.look ?? other.look ?? null,
          party: other.state?.party ?? other.party ?? null,
          ti: charQuests.get(other.char?.id)?.wornTitle ?? null,
        })),
      }));
      for (const [otherId, other] of others) {
        if (other.ws.readyState !== WebSocket.OPEN) continue;
        other.ws.send(JSON.stringify({
          t: "roster",
          add: [{
            id,
            char: charId,
            name: char.name,
            user: account.username,
            place: player.place || currentRegion,
            look: player.look ?? player.state?.look ?? char.look ?? null,
            party: player.party ?? player.state?.party ?? null,
            ti: charQuests.get(charId)?.wornTitle ?? null,
          }],
        }));
        if (player.lastA) other.ws.send(JSON.stringify({ t: "f", p: [{ id, a: player.lastA, m: player.lastM ?? null, ts: Date.now() }] }));
        const otherA = other.lastA || other.state?.a || other.join?.a;
        if (otherA) ws.send(JSON.stringify({ t: "f", p: [{ id: otherId, a: otherA, m: other.lastM ?? null, ts: Date.now() }] }));
      }
      return true;
    };

    const userRecord = users.get(account.username.toLowerCase());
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
      try {
        message = JSON.parse(text);
      } catch (err) {
        console.warn(`[WS PARSE ERROR] Invalid JSON from ${char?.name || account.username || id}:`, text.slice(0, 120));
        return;
      }

      handleWebSocketMessage(ctx, message);
    });

    ws.on("close", () => {
      stopPartySync(ctx);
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
        const releasedWilds = [];
        for (const wire of activePty.wilds?.values() ?? []) {
          if (wire.by === id) {
            delete wire.by;
            releasedWilds.push(wire);
          }
        }
        activePty.members = activePty.members.filter(m => m.id !== id);
        if (activePty.members.length === 0) {
          activeParties.delete(activePty.id);
        } else {
          if (activePty.leader === id) activePty.leader = activePty.members[0].id;
          broadcastPartyState(activePty);
          for (const wire of releasedWilds) {
            const packet = JSON.stringify({ t: "wd", add: [wire] });
            for (const member of activePty.members) {
              if (member.ws.readyState === WebSocket.OPEN) member.ws.send(packet);
            }
          }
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
}
