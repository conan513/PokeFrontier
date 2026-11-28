import { WebSocket } from "ws";
import { rooms, activeTrades, activeParties, activeDuels } from "./state.js";

export function roomKeyFor(region, channel, eventId = "") {
  return eventId ? `${region}:ev:${eventId}` : `${region}:${channel}`;
}

export function roomFor(region, channel, eventId = "") {
  const key = roomKeyFor(region, channel, eventId);
  if (!rooms.has(key)) {
    const room = new Map();
    room.region = region;
    rooms.set(key, room);
  }
  return rooms.get(key);
}

export function broadcastToRoom(place, payload) {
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

export function broadcastToAllRooms(payload) {
  const jsonStr = JSON.stringify(payload);
  for (const [, room] of rooms) {
    for (const [, player] of room) {
      if (player.ws.readyState === WebSocket.OPEN) {
        player.ws.send(jsonStr);
      }
    }
  }
}

export function notifyPlayer(charIdOrUser, payload) {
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

export function findActiveTrade(playerId) {
  for (const [tradeId, trade] of activeTrades) {
    if (trade.p1.id === playerId || trade.p2.id === playerId) {
      const me = trade.p1.id === playerId ? trade.p1 : trade.p2;
      const other = trade.p1.id === playerId ? trade.p2 : trade.p1;
      return { trade, me, other };
    }
  }
  return null;
}

export function findActiveParty(playerId) {
  for (const [partyId, party] of activeParties) {
    if (party.members.some(m => m.id === playerId)) {
      return party;
    }
  }
  return null;
}

export function broadcastPartyState(party) {
  party.v = (party.v || 0) + 1;
  const publicMembers = party.members.map(m => ({
    id: m.id,
    name: m.name,
    user: m.user,
    place: m.place,
  }));
  const tok = {
    id: String(party.id || "pty").replace(/[^A-Za-z0-9]/g, "").slice(0, 40) || "pty1",
    v: party.v,
    m: party.members.slice(0, 8).map(m => [
      String(m.id || "1").slice(0, 48),
      String(m.user || m.name || "user").slice(0, 48),
      String(m.name || "Player").slice(0, 48),
    ]),
    ...(party.ad ? { ad: party.ad } : {}),
  };
  const payload = JSON.stringify({
    t: "party",
    op: "state",
    leader: party.leader,
    members: publicMembers,
    tok,
    ad: party.ad ?? null,
  });
  for (const m of party.members) {
    if (m.ws.readyState === WebSocket.OPEN) {
      m.ws.send(payload);
      if (m.id !== party.leader && party.wilds?.size) {
        const wildIds = [...party.wilds.keys()];
        if (!m.place || !party.wildsRegion || m.place === party.wildsRegion) {
          m.ws.send(JSON.stringify({ t: "wd", add: [...party.wilds.values()] }));
        } else {
          m.ws.send(JSON.stringify({ t: "wd", out: wildIds }));
        }
      }
    }
  }
}

export function findActiveDuel(playerId) {
  for (const [duelId, duel] of activeDuels) {
    if (duel.p1.id === playerId || duel.p2.id === playerId) {
      const me = duel.p1.id === playerId ? duel.p1 : duel.p2;
      const foe = duel.p1.id === playerId ? duel.p2 : duel.p1;
      return { duel, me, foe };
    }
  }
  return null;
}
