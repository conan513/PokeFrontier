import { WebSocket } from "ws";
import { activeParties, rooms } from "../state.js";
import { findActiveParty } from "../rooms.js";

/**
 * Active party world-host sessions keyed by partyId.
 * Each session shares the Party Leader's wild world with co-located guests.
 */
export const partyHostSessions = new Map();

export function normalizePartyArea(area) {
  const raw = String(area || "").trim();
  if (!raw) return "";
  if (raw.startsWith("world-")) return `world:${raw.slice(6)}`;
  return raw;
}

function sendPacket(ws, payload) {
  if (!ws || ws.readyState !== WebSocket.OPEN) return false;
  ws.send(JSON.stringify(payload));
  return true;
}

function findPlayerById(playerId, preferredRoom) {
  if (preferredRoom?.has(playerId)) {
    return preferredRoom.get(playerId);
  }
  for (const [, r] of rooms) {
    if (r.has(playerId)) return r.get(playerId);
  }
  return null;
}

function resolveMemberSocket(member, preferredRoom) {
  const roomPlayer = findPlayerById(member.id, preferredRoom);
  return roomPlayer?.ws || member.ws || null;
}

function resolveMemberArea(member, party, preferredRoom) {
  const roomPlayer = findPlayerById(member.id, preferredRoom);
  const rawPlace = roomPlayer?.place || member.place || party?.region || "";
  return normalizePartyArea(rawPlace);
}

function sendOffToIds(ids, party, preferredRoom, why, area = "") {
  const payload = { t: "phost", op: "off", why, ...(area ? { area } : {}) };
  for (const memberId of ids) {
    const member = party?.members?.find((m) => m.id === memberId);
    const ws = member ? resolveMemberSocket(member, preferredRoom) : findPlayerById(memberId, preferredRoom)?.ws;
    sendPacket(ws, payload);
  }
}

function claimsWireObject(session) {
  const out = {};
  for (const [wildId, claim] of session.claims) {
    out[wildId] = claim.initiatorId;
  }
  return out;
}

function applyClaimToWireEntry(entry, claims) {
  if (!entry || entry.id === undefined) return entry;
  const claim = claims.get(Number(entry.id));
  if (!claim) return entry;
  return { ...entry, by: claim.initiatorId };
}

function closeSession(session, party, preferredRoom, why, extraRecipients = []) {
  partyHostSessions.delete(session.partyId);
  const recipients = new Set([...session.guestIds, session.leaderId, ...extraRecipients]);
  sendOffToIds(recipients, party, preferredRoom, why, session.area);
}

/**
 * Reconciles host/guest roles for a party whenever membership, leadership,
 * disconnect, or player location (`place` / `region`) changes.
 */
export function syncPartyHost(party, { room = null, reason = "sync", oldLeaderLeft = false, oldLeaderId = null, removedIds = [] } = {}) {
  for (const removedId of removedIds) {
    const player = findPlayerById(removedId, room);
    sendPacket(player?.ws, { t: "phost", op: "off", why: reason || "left-party" });
  }

  if (!party) {
    if (removedIds.length) {
      for (const [partyId, session] of partyHostSessions) {
        if (removedIds.includes(session.leaderId) || removedIds.some((rid) => session.guestIds.has(rid))) {
          closeSession(session, null, room, oldLeaderLeft ? "leader-left" : reason, removedIds);
          partyHostSessions.delete(partyId);
        }
      }
    }
    return;
  }

  const existing = partyHostSessions.get(party.id);

  // Rule: If the party leader leaves or disconnects, tear down hosting and restore local worlds for all members.
  if (oldLeaderLeft || (oldLeaderId && oldLeaderId !== party.leader)) {
    if (existing) {
      closeSession(existing, party, room, "leader-left", removedIds);
    } else {
      sendOffToIds(
        party.members.map((m) => m.id),
        party,
        room,
        "leader-left",
      );
    }
    return;
  }

  if (!party.members || party.members.length < 2) {
    if (existing) {
      closeSession(existing, party, room, reason || "alone", removedIds);
    }
    return;
  }

  const leaderMember = party.members.find((m) => m.id === party.leader);
  const leaderWs = leaderMember ? resolveMemberSocket(leaderMember, room) : null;
  const leaderArea = leaderMember ? resolveMemberArea(leaderMember, party, room) : "";

  if (!leaderMember || !leaderWs || leaderWs.readyState !== WebSocket.OPEN || !leaderArea) {
    if (existing) {
      closeSession(existing, party, room, "leader-left", removedIds);
    }
    return;
  }

  // If the leader moved to another area or leadership changed, restore all old hosted members first.
  if (existing && (existing.leaderId !== party.leader || existing.area !== leaderArea)) {
    const stopReason = existing.leaderId !== party.leader ? "leader-changed" : "leader-moved";
    closeSession(existing, party, room, stopReason, removedIds);
  }

  const matchingGuests = new Map();
  for (const member of party.members) {
    if (member.id === party.leader) continue;
    const mWs = resolveMemberSocket(member, room);
    if (!mWs || mWs.readyState !== WebSocket.OPEN) continue;
    const mArea = resolveMemberArea(member, party, room);
    if (mArea === leaderArea) {
      matchingGuests.set(member.id, mWs);
    }
  }

  if (matchingGuests.size === 0) {
    const current = partyHostSessions.get(party.id);
    if (current) {
      closeSession(current, party, room, reason || "no-guests", removedIds);
    }
    return;
  }

  let session = partyHostSessions.get(party.id);
  let created = false;
  if (!session) {
    session = {
      partyId: party.id,
      leaderId: party.leader,
      area: leaderArea,
      guestIds: new Set(),
      snapshot: new Map(),
      claims: new Map(),
    };
    partyHostSessions.set(party.id, session);
    created = true;
  }

  // Drop guests who left the area
  let guestsChanged = created;
  for (const prevGuestId of [...session.guestIds]) {
    if (!matchingGuests.has(prevGuestId)) {
      session.guestIds.delete(prevGuestId);
      for (const claim of session.claims.values()) {
        if (claim.inBallBy === prevGuestId) claim.inBallBy = null;
      }
      if (!removedIds.includes(prevGuestId)) {
        const m = party.members.find((entry) => entry.id === prevGuestId);
        const mWs = m ? resolveMemberSocket(m, room) : findPlayerById(prevGuestId, room)?.ws;
        sendPacket(mWs, { t: "phost", op: "off", why: reason || "left-area", area: session.area });
      }
      guestsChanged = true;
    }
  }

  // Add newly co-located guests
  const newlyAdded = [];
  for (const [guestId, guestWs] of matchingGuests) {
    if (!session.guestIds.has(guestId)) {
      session.guestIds.add(guestId);
      newlyAdded.push([guestId, guestWs]);
      guestsChanged = true;
    }
  }

  if (created || guestsChanged) {
    sendPacket(leaderWs, {
      t: "phost",
      op: created ? "host" : "guests",
      partyId: party.id,
      area: leaderArea,
      leaderId: party.leader,
      guests: [...session.guestIds],
      claims: claimsWireObject(session),
    });
  }

  for (const [, guestWs] of newlyAdded) {
    sendPacket(guestWs, {
      t: "phost",
      op: "guest",
      partyId: party.id,
      area: leaderArea,
      leaderId: party.leader,
      claims: claimsWireObject(session),
    });
    if (session.snapshot.size > 0) {
      const list = [...session.snapshot.values()].map((entry) => applyClaimToWireEntry(entry, session.claims));
      sendPacket(guestWs, {
        t: "phost",
        op: "snap",
        area: leaderArea,
        leaderId: party.leader,
        list,
        claims: claimsWireObject(session),
      });
    }
  }
}

export function syncAllPartyHostsForRoom(room, reason = "sync") {
  for (const party of activeParties.values()) {
    syncPartyHost(party, { room, reason });
  }
}

function sendToSessionGuests(session, party, room, payload, excludeId = null) {
  const json = JSON.stringify(payload);
  for (const guestId of session.guestIds) {
    if (guestId === excludeId) continue;
    const member = party.members.find((m) => m.id === guestId);
    const ws = member ? resolveMemberSocket(member, room) : null;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(json);
    }
  }
}

function broadcastToSession(session, party, room, payload, excludeId = null) {
  const json = JSON.stringify(payload);
  if (session.leaderId !== excludeId) {
    const leader = party.members.find((m) => m.id === session.leaderId);
    const leaderWs = leader ? resolveMemberSocket(leader, room) : null;
    if (leaderWs && leaderWs.readyState === WebSocket.OPEN) leaderWs.send(json);
  }
  sendToSessionGuests(session, party, room, payload, excludeId);
}

function getOrCreateClaim(session, wildId, playerId) {
  const numericId = Number(wildId);
  if (!Number.isFinite(numericId) || numericId <= 0) return null;
  let claim = session.claims.get(numericId);
  let created = false;
  if (!claim) {
    claim = {
      initiatorId: String(playerId),
      contributors: new Set([String(playerId)]),
      inBallBy: null,
      at: Date.now(),
    };
    session.claims.set(numericId, claim);
    created = true;
  } else {
    claim.contributors.add(String(playerId));
    claim.at = Date.now();
  }
  return { claim, created };
}

/**
 * Handles client->server `phost` protocol messages.
 */
export function handlePartyHostMessage(ctx, message) {
  if (message?.t !== "phost") return false;
  const { ws, id, room } = ctx;
  const party = findActiveParty(id);
  const session = party ? partyHostSessions.get(party.id) : null;
  if (!party || !session) return true;

  const op = String(message.op || "");
  const area = message.area ? normalizePartyArea(message.area) : session.area;
  if (area && area !== session.area) {
    return true;
  }

  // Host (Party Leader) messages
  if (id === session.leaderId) {
    if (op === "snap") {
      const incoming = Array.isArray(message.list) ? message.list.slice(0, 1200) : [];
      session.snapshot.clear();
      const now = Date.now();
      const nextIds = new Set();
      for (const entry of incoming) {
        if (!entry || entry.id === undefined) continue;
        const wid = Number(entry.id);
        if (!Number.isFinite(wid) || wid <= 0) continue;
        nextIds.add(wid);
        session.snapshot.set(wid, entry);
      }
      // Prune old claims whose wilds disappeared from the host's world >5s ago
      for (const [wid, claim] of session.claims) {
        if (!nextIds.has(wid) && now - claim.at > 5000) {
          session.claims.delete(wid);
        }
      }
      const list = [...session.snapshot.values()].map((entry) => applyClaimToWireEntry(entry, session.claims));
      sendToSessionGuests(session, party, room, {
        t: "phost",
        op: "snap",
        area: session.area,
        leaderId: session.leaderId,
        list,
        claims: claimsWireObject(session),
      });
      return true;
    }

    if (op === "tick") {
      const add = Array.isArray(message.add)
        ? message.add.slice(0, 600).map((entry) => {
            const wid = Number(entry?.id);
            if (Number.isFinite(wid) && wid > 0) session.snapshot.set(wid, entry);
            return applyClaimToWireEntry(entry, session.claims);
          })
        : [];
      const s = Array.isArray(message.s)
        ? message.s.slice(0, 1200).map((tup) => {
            if (!Array.isArray(tup)) return tup;
            const wid = Number(tup[0]);
            const snap = session.snapshot.get(wid);
            const claim = session.claims.get(wid);
            const nextTup = claim ? [...tup] : tup;
            if (claim) nextTup[5] = claim.initiatorId;
            if (snap) {
              snap.x = tup[1];
              snap.z = tup[2];
              snap.facing = tup[3];
              snap.anim = tup[4];
              snap.by = claim ? claim.initiatorId : (tup[5] ?? snap.by);
              if (tup[6] !== undefined) snap.air = tup[6];
              if (tup[7] !== undefined) snap.sh = tup[7];
              if (tup[8] !== undefined) snap.hp = tup[8];
              else delete snap.hp;
              if (tup[9] !== undefined) snap.lk = tup[9];
            }
            return nextTup;
          })
        : [];
      const ko = Array.isArray(message.ko) ? message.ko.slice(0, 50) : [];
      const out = Array.isArray(message.out) ? message.out.slice(0, 80) : [];
      const cry = Array.isArray(message.cry) ? message.cry.slice(0, 40) : [];
      const koMeta = Array.isArray(message.koMeta) ? message.koMeta.slice(0, 50) : [];

      for (const koTup of ko) {
        const wid = Number(Array.isArray(koTup) ? koTup[0] : koTup);
        const claim = session.claims.get(wid);
        if (claim && koMeta.length) {
          const meta = koMeta.find((m) => Number(m?.id) === wid);
          if (meta) {
            const xpPayload = JSON.stringify({
              t: "phost",
              op: "ko-xp",
              area: session.area,
              wildId: wid,
              national: meta.national,
              level: meta.level,
              exp: meta.exp,
            });
            for (const contribId of claim.contributors) {
              if (contribId === session.leaderId) continue;
              if (!session.guestIds.has(contribId)) continue;
              const m = party.members.find((entry) => entry.id === contribId);
              const mWs = m ? resolveMemberSocket(m, room) : null;
              if (mWs && mWs.readyState === WebSocket.OPEN) mWs.send(xpPayload);
            }
          }
        }
        session.snapshot.delete(wid);
        session.claims.delete(wid);
      }
      for (const outId of out) {
        const wid = Number(outId);
        session.snapshot.delete(wid);
        session.claims.delete(wid);
      }

      sendToSessionGuests(session, party, room, {
        t: "phost",
        op: "tick",
        area: session.area,
        ...(add.length ? { add } : {}),
        ...(s.length ? { s } : {}),
        ...(ko.length ? { ko } : {}),
        ...(out.length ? { out } : {}),
        ...(cry.length ? { cry } : {}),
        claims: claimsWireObject(session),
      });
      return true;
    }

    if (op === "claim-init") {
      const wid = Number(message.wildId);
      const res = getOrCreateClaim(session, wid, id);
      if (res?.created) {
        broadcastToSession(session, party, room, {
          t: "phost",
          op: "claim",
          area: session.area,
          wildId: wid,
          by: res.claim.initiatorId,
          claims: claimsWireObject(session),
        });
      }
      return true;
    }

    if (op === "ball-try" || op === "inball") {
      const wid = Number(message.wildId);
      const existingClaim = session.claims.get(wid);
      if (existingClaim && existingClaim.initiatorId !== id) {
        sendPacket(ws, {
          t: "phost",
          op: "ball-deny",
          area: session.area,
          wildId: wid,
          by: existingClaim.initiatorId,
        });
        return true;
      }
      const res = getOrCreateClaim(session, wid, id);
      if (res && op === "inball") res.claim.inBallBy = id;
      if (res?.created) {
        broadcastToSession(session, party, room, {
          t: "phost",
          op: "claim",
          area: session.area,
          wildId: wid,
          by: res.claim.initiatorId,
          claims: claimsWireObject(session),
        });
      }
      if (op === "inball") {
        sendToSessionGuests(session, party, room, {
          t: "phost",
          op: "inball",
          area: session.area,
          wildId: wid,
          fromId: id,
        });
      }
      return true;
    }

    if (op === "outball") {
      const wid = Number(message.wildId);
      const claim = session.claims.get(wid);
      if (claim && claim.inBallBy === id) claim.inBallBy = null;
      sendToSessionGuests(session, party, room, {
        t: "phost",
        op: "outball",
        area: session.area,
        wildId: wid,
        fromId: id,
      });
      return true;
    }

    if (op === "caught") {
      const wid = Number(message.wildId);
      const claim = session.claims.get(wid);
      if (claim && claim.initiatorId !== id) {
        sendPacket(ws, {
          t: "phost",
          op: "ball-deny",
          area: session.area,
          wildId: wid,
          by: claim.initiatorId,
        });
        return true;
      }
      session.claims.delete(wid);
      session.snapshot.delete(wid);
      sendToSessionGuests(session, party, room, {
        t: "phost",
        op: "tick",
        area: session.area,
        out: [wid],
        claims: claimsWireObject(session),
      });
      return true;
    }

    return true;
  }

  // Guest messages
  if (!session.guestIds.has(id)) return true;

  if (op === "hit") {
    const wid = Number(message.wildId);
    const res = getOrCreateClaim(session, wid, id);
    if (!res) return true;
    if (res.created) {
      broadcastToSession(session, party, room, {
        t: "phost",
        op: "claim",
        area: session.area,
        wildId: wid,
        by: res.claim.initiatorId,
        claims: claimsWireObject(session),
      });
    }
    const leader = party.members.find((m) => m.id === session.leaderId);
    const leaderWs = leader ? resolveMemberSocket(leader, room) : null;
    sendPacket(leaderWs, {
      t: "phost",
      op: "hit",
      area: session.area,
      wildId: wid,
      fromId: id,
      initiatorId: res.claim.initiatorId,
      dmgFrac: Number(message.dmgFrac) || 0,
      dmg: Number(message.dmg) || 0,
      move: Number(message.move) || 0,
      moveType: Number(message.moveType) || 0,
      mult: Number(message.mult) || 1,
      power: Number(message.power) || 0,
      x: message.x,
      z: message.z,
      fx: message.fx,
    });
    return true;
  }

  if (op === "ball-try" || op === "inball") {
    const wid = Number(message.wildId);
    const existingClaim = session.claims.get(wid);
    if (existingClaim && existingClaim.initiatorId !== id) {
      sendPacket(ws, {
        t: "phost",
        op: "ball-deny",
        area: session.area,
        wildId: wid,
        by: existingClaim.initiatorId,
      });
      return true;
    }
    const res = getOrCreateClaim(session, wid, id);
    if (!res) return true;
    if (op === "inball") res.claim.inBallBy = id;
    if (res.created) {
      broadcastToSession(session, party, room, {
        t: "phost",
        op: "claim",
        area: session.area,
        wildId: wid,
        by: res.claim.initiatorId,
        claims: claimsWireObject(session),
      });
    }
    if (op === "inball") {
      const leader = party.members.find((m) => m.id === session.leaderId);
      const leaderWs = leader ? resolveMemberSocket(leader, room) : null;
      sendPacket(leaderWs, {
        t: "phost",
        op: "inball",
        area: session.area,
        wildId: wid,
        fromId: id,
        ball: message.ball,
      });
    }
    return true;
  }

  if (op === "outball") {
    const wid = Number(message.wildId);
    const claim = session.claims.get(wid);
    if (!claim || claim.initiatorId !== id) return true;
    if (claim.inBallBy === id) claim.inBallBy = null;
    const leader = party.members.find((m) => m.id === session.leaderId);
    const leaderWs = leader ? resolveMemberSocket(leader, room) : null;
    sendPacket(leaderWs, {
      t: "phost",
      op: "outball",
      area: session.area,
      wildId: wid,
      fromId: id,
    });
    return true;
  }

  if (op === "caught") {
    const wid = Number(message.wildId);
    const claim = session.claims.get(wid);
    if (!claim || claim.initiatorId !== id) {
      sendPacket(ws, {
        t: "phost",
        op: "ball-deny",
        area: session.area,
        wildId: wid,
        by: claim?.initiatorId ?? session.leaderId,
      });
      return true;
    }
    session.claims.delete(wid);
    session.snapshot.delete(wid);
    const leader = party.members.find((m) => m.id === session.leaderId);
    const leaderWs = leader ? resolveMemberSocket(leader, room) : null;
    sendPacket(leaderWs, {
      t: "phost",
      op: "caught",
      area: session.area,
      wildId: wid,
      fromId: id,
      ball: message.ball,
    });
    sendToSessionGuests(session, party, room, {
      t: "phost",
      op: "tick",
      area: session.area,
      out: [wid],
      claims: claimsWireObject(session),
    }, id);
    return true;
  }

  return true;
}
