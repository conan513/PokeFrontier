import { WebSocket } from "ws";
import { friends, activeTrades, activeDuels, activeParties, rooms, charQuests } from "../state.js";
import { findActiveParty, findActiveTrade, findActiveDuel, broadcastPartyState, roomFor } from "../rooms.js";
import { getWeather } from "../utils.js";
import { getRegionMarks, getActiveDigSites, getActiveRegionPiles, getRegionFarmCrops } from "../dig.js";
import { processBossClaims } from "./minigames.js";
import { sendRoomHomeState } from "./homes.js";
import { syncPartyHost } from "./party-host.js";

function wornTitleFor(charId) {
  return charQuests.get(charId)?.wornTitle ?? null;
}

export function normalizePartyList(party) {
  return Array.isArray(party) ? party : [];
}

export function buildRosterPlayerEntry(playerId, player, fallback = {}) {
  const charId = player?.char?.id ?? fallback.charId;
  const lg = (typeof player?.lg === "string" && player.lg)
    ? player.lg
    : ((typeof player?.state?.lg === "string" && player.state.lg) ? player.state.lg : (typeof fallback.lg === "string" && fallback.lg ? fallback.lg : null));
  const ti = fallback.ti !== undefined ? fallback.ti : wornTitleFor(charId);
  return {
    id: playerId,
    char: charId,
    name: player?.char?.name ?? fallback.name,
    user: player?.char?.user ?? fallback.user,
    place: fallback.place ?? (player?.place || player?.state?.place || player?.join?.place || ""),
    look: fallback.look !== undefined ? fallback.look : (player?.look ?? player?.state?.look ?? player?.char?.look ?? null),
    party: normalizePartyList(fallback.party !== undefined ? fallback.party : (player?.party ?? player?.state?.party)),
    ti,
    ...(lg ? { lg } : {}),
  };
}

const FORWARDED_FRAME_KEYS = ["mt", "v", "b", "outs", "fl", "ou", "hb", "fx", "dz", "mv", "nb", "w", "u", "bh", "sc", "i"];

export function buildSFrame(player, id, message) {
  const frame = {
    id,
    a: message.a,
    m: message.m ?? null,
    ts: normalizeFrameTs(player, message.ts),
  };
  for (const key of FORWARDED_FRAME_KEYS) {
    if (message[key] !== undefined) {
      frame[key] = message[key];
    }
  }
  return frame;
}

export function forRegionPlayers(region, visit) {
  const prefix = `${region}:`;
  for (const [roomKey, regionRoom] of rooms) {
    if (!roomKey.startsWith(prefix)) continue;
    for (const [playerId, player] of regionRoom) visit(playerId, player);
  }
}

export function broadcastToRegion(region, payload, excludeId) {
  const json = typeof payload === "string" ? payload : JSON.stringify(payload);
  forRegionPlayers(region, (playerId, player) => {
    if (playerId !== excludeId && player.ws.readyState === WebSocket.OPEN) {
      player.ws.send(json);
    }
  });
}

function getRegionPlayers(region) {
  const players = [];
  forRegionPlayers(region, (playerId, player) => players.push([playerId, player]));
  return players;
}

export function handleBatchedFrames(ctx, message) {
  const { ws, id, currentRegion } = ctx;
      broadcastToRegion(currentRegion, message, id);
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

  return true;
}

export function normalizeFrameTs(player, clientTs) {
  const now = Date.now();
  if (typeof clientTs === "number" && Number.isFinite(clientTs)) {
    if (!player) return now;
    if (player.tsOffset === undefined) {
      player.tsOffset = now - clientTs;
    }
    let ts = Math.round(clientTs + player.tsOffset);
    if (Math.abs(ts - now) > 5000) {
      player.tsOffset = now - clientTs;
      ts = now;
    }
    if (player.lastSentTs !== undefined && ts <= player.lastSentTs) {
      ts = player.lastSentTs + 1;
    }
    player.lastSentTs = ts;
    return ts;
  }
  if (!player) return now;
  const ts = player.lastSentTs !== undefined && now <= player.lastSentTs
    ? player.lastSentTs + 1
    : now;
  player.lastSentTs = ts;
  return ts;
}

export function handleMovement(ctx, message) {
  const type = message.t;
  if (!["active", "join", "state", "s", "mv", "cross"].includes(type)) return false;

  const { ws, char, account, id, charId } = ctx;
  let { channel, eventId } = ctx;
  let room = ctx.room;
  let currentRegion = ctx.currentRegion;

  if (type === "active") {
    broadcastToRegion(currentRegion, { ...message, id }, id);
    return true;
  }

  if (message.t === "join") {
      const player = room.get(id);
      const myPlace = message.place || currentRegion;
      if (player) {
        player.joined = true;
        player.state = message;
        player.join = message;
        player.place = myPlace;
        if (message.look !== undefined) player.look = message.look;
        if (Array.isArray(message.party)) player.party = message.party;
        else if (!Array.isArray(player.party)) player.party = [];
        if (typeof message.lg === "string" && message.lg) player.lg = message.lg;
        if (message.look && char) {
          char.look = message.look;
        }
        if (message.a) player.lastA = message.a;
        if (message.m) player.lastM = message.m;
        if (message.a) {
          player.lastFrame = buildSFrame(player, id, message);
        }
      }
      const myPty = findActiveParty(id);
      if (myPty) {
        const mem = myPty.members.find((m) => m.id === id);
        if (mem) mem.place = myPlace;
        syncPartyHost(myPty, { room, reason: "join" });
      }
      const rosterUpdate = {
        t: "roster",
        add: [buildRosterPlayerEntry(id, player, {
          charId,
          name: char.name,
          user: account.username,
          place: myPlace,
          look: message.look ?? player?.look ?? char?.look ?? null,
          party: normalizePartyList(message.party ?? player?.party),
          lg: typeof message.lg === "string" && message.lg ? message.lg : player?.lg,
        })],
      };
      broadcastToRegion(currentRegion, rosterUpdate, id);
      for (const [otherId, other] of getRegionPlayers(currentRegion)) {
        if (otherId === id) continue;
        const otherPlace = other.place || other.state?.place || other.join?.place || currentRegion;
        if (otherId !== id && message.a && other.ws.readyState === WebSocket.OPEN) {
          const initFrame = player?.lastFrame ?? buildSFrame(player, id, message);
          other.ws.send(JSON.stringify({ t: "f", p: [initFrame] }));
        }
        ws.send(JSON.stringify({
          t: "roster",
          add: [buildRosterPlayerEntry(otherId, other, { place: otherPlace })],
        }));
        const otherA = other.lastA || other.state?.a || other.join?.a;
        if (other.lastFrame || otherA) {
          const otherFrame = other.lastFrame
            ? { ...other.lastFrame, ts: normalizeFrameTs(other) }
            : { id: otherId, a: otherA, m: other.lastM || other.state?.m || other.join?.m || null, ts: normalizeFrameTs(other) };
          ws.send(JSON.stringify({ t: "f", p: [otherFrame] }));
        }
      }

    return true;
  }
  if (message.t === "state") {
      const player = room.get(id);
      if (player && message.state) player.lastA = message.state;
      const sFlat = { id, a: message.state, m: null, ts: normalizeFrameTs(player) };
      broadcastToRegion(currentRegion, { t: "f", p: [sFlat] }, id);

    return true;
  }
  if (message.t === "s") {
      const player = room.get(id);
      if (player) {
        if (message.a) player.lastA = message.a;
        if (message.m) player.lastM = message.m;
        if (!player.joined) {
          player.joined = true;
          if (!player.place) player.place = currentRegion;
          const lateAdd = {
            t: "roster",
            add: [buildRosterPlayerEntry(id, player, {
              charId,
              name: char.name,
              user: account.username,
              place: player.place,
            })],
          };
          broadcastToRegion(currentRegion, lateAdd, id);
        }
      }
      const sFrame = buildSFrame(player, id, message);
      if (player) player.lastFrame = sFrame;
      broadcastToRegion(currentRegion, { t: "f", p: [sFrame] }, id);
      if (Array.isArray(message.boss) && message.boss.length > 0) {
        processBossClaims(ctx, message.boss);
      }

      if (Array.isArray(message.a) && message.a.length >= 2) {
        const posX = Number(message.a[0]);
        const posZ = Number(message.a[2] !== undefined ? message.a[2] : message.a[1]);
        const myParty = findActiveParty(id);
        if (myParty) {
          const member = myParty.members.find((entry) => entry.id === id);
          if (member) member.place = player?.place || currentRegion;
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
        const storedFriends = friends.get(account.username) ?? friends.get(account.username.toLowerCase()) ?? [];
        const friendSet = new Set([
          ...(player?.friendUsers ?? []),
          ...storedFriends.filter((f) => f && f.state === "friend" && f.user).map((f) => f.user.toLowerCase()),
        ]);
        if (friendSet.size > 0) {
          const friendPkt = JSON.stringify({ t: "friendat", id, place: player?.place || currentRegion, at: [posX, Number(message.a[1])] });
          for (const [otherId, other] of room) {
            if (otherId !== id && other.char?.user && friendSet.has(other.char.user.toLowerCase()) && other.ws.readyState === WebSocket.OPEN) {
              other.ws.send(friendPkt);
            }
          }
        }
      }

    return true;
  }
  if (message.t === "mv") {
      const player = room.get(id);
      if (player) {
        player.mvOp = message.op;
      }
      if (message.op === "unstuck" && ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ t: "mv", op: "unstuck", own: true }));
      }

    return true;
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
          const prevPlayer = room.get(id);
          room.delete(id);
          broadcastToRegion(currentRegion, { t: "roster", del: [id], out: [id], o: [id] }, id);
          currentRegion = targetRegion;
          room = roomFor(currentRegion, channel, eventId);
          ctx.currentRegion = currentRegion;
          ctx.room = room;
          const preservedLook = prevPlayer?.look ?? prevPlayer?.state?.look ?? char?.look ?? null;
          const preservedParty = normalizePartyList(prevPlayer?.party ?? prevPlayer?.state?.party);
          const preservedLg = prevPlayer?.lg ?? prevPlayer?.state?.lg ?? null;
          const playerEntry = {
            id,
            ws,
            char,
            joined: prevPlayer?.joined ?? true,
            place: currentRegion,
            look: preservedLook,
            party: preservedParty,
            ...(preservedLg ? { lg: preservedLg } : {}),
            state: prevPlayer?.state ?? null,
            lastA: prevPlayer?.lastA,
            lastM: prevPlayer?.lastM,
            lastFrame: prevPlayer?.lastFrame,
            tsOffset: prevPlayer?.tsOffset,
            lastSentTs: prevPlayer?.lastSentTs,
          };
          room.set(id, playerEntry);
          const roomRoster = getRegionPlayers(currentRegion).filter(([otherId]) => otherId !== id).map(([otherId, other]) => (
            buildRosterPlayerEntry(otherId, other, {
              place: other.place || other.state?.place || currentRegion,
            })
          ));
          ws.send(JSON.stringify({ t: "roster", add: roomRoster }));
          broadcastToRegion(currentRegion, {
            t: "roster",
            add: [buildRosterPlayerEntry(id, playerEntry, {
              charId,
              name: char?.name,
              user: account.username,
              place: currentRegion,
              look: preservedLook,
              party: preservedParty,
              lg: preservedLg,
            })],
          }, id);
          if (playerEntry.lastFrame || playerEntry.lastA) {
            const ownFrame = playerEntry.lastFrame
              ? { ...playerEntry.lastFrame, ts: normalizeFrameTs(playerEntry) }
              : { id, a: playerEntry.lastA, m: playerEntry.lastM ?? null, ts: normalizeFrameTs(playerEntry) };
            broadcastToRegion(currentRegion, { t: "f", p: [ownFrame] }, id);
          }
          for (const [otherId, other] of getRegionPlayers(currentRegion)) {
            if (otherId === id) continue;
            const otherA = other.lastA || other.state?.a || other.join?.a;
            if (other.lastFrame || otherA) {
              const otherFrame = other.lastFrame
                ? { ...other.lastFrame, ts: normalizeFrameTs(other) }
                : { id: otherId, a: otherA, m: other.lastM || other.state?.m || other.join?.m || null, ts: normalizeFrameTs(other) };
              ws.send(JSON.stringify({ t: "f", p: [otherFrame] }));
            }
          }
          ws.send(JSON.stringify({ t: "sky", sky: getWeather(currentRegion) }));
          ws.send(JSON.stringify({ t: "piles", place: currentRegion, list: getActiveRegionPiles(currentRegion) }));
          ws.send(JSON.stringify({ t: "dig", op: "sites", place: currentRegion, list: getActiveDigSites(currentRegion) }));
          const regionFarm = getRegionFarmCrops(currentRegion, charId);
          ws.send(JSON.stringify({ t: "farm", op: "crops", all: true, rows: regionFarm.rows, mine: regionFarm.mine }));
          const currentRegMarks = getRegionMarks(currentRegion);
          if (currentRegMarks.length > 0) {
            ws.send(JSON.stringify({ t: "marks", add: currentRegMarks }));
          }
          sendRoomHomeState(ws, currentRegion);
        }
        return true;
      }


  return true;
}
