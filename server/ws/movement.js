import { WebSocket } from "ws";
import { friends, activeTrades, activeDuels, activeParties, rooms, charQuests } from "../state.js";
import { findActiveParty, findActiveTrade, findActiveDuel, broadcastPartyState, roomFor } from "../rooms.js";
import { getWeather } from "../utils.js";
import { getRegionMarks, getActiveDigSites, getActiveRegionPiles, getRegionFarmCrops } from "../dig.js";

function wornTitleFor(charId) {
  return charQuests.get(charId)?.wornTitle ?? null;
}

export function handleBatchedFrames(ctx, message) {
  const { ws, room, id } = ctx;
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
  if (!["join", "state", "s", "mv", "cross"].includes(type)) return false;

  const { ws, char, account, id, charId } = ctx;
  let { channel, eventId } = ctx;
  let room = ctx.room;
  let currentRegion = ctx.currentRegion;

  if (message.t === "join") {
      const player = room.get(id);
      const myPlace = message.place || currentRegion;
      if (player) {
        player.joined = true;
        player.state = message;
        player.join = message;
        player.place = myPlace;
        player.look = message.look;
        player.party = message.party;
        if (message.look && char) {
          char.look = message.look;
        }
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
              ti: wornTitleFor(charId),
            }],
          }));
          if (message.a) {
            const initFrame = { id, a: message.a, m: message.m ?? null, ts: normalizeFrameTs(player, message.ts) };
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
            ti: wornTitleFor(other.char?.id),
          }],
        }));
        const otherA = other.lastA || other.state?.a || other.join?.a;
        if (otherA) {
          const otherFrame = { id: otherId, a: otherA, m: other.lastM || other.state?.m || other.join?.m || null, ts: normalizeFrameTs(other) };
          ws.send(JSON.stringify({ t: "f", p: [otherFrame] }));
        }
      }

    return true;
  }
  if (message.t === "state") {
      const player = room.get(id);
      if (player && message.state) player.lastA = message.state;
      const sFlat = { id, a: message.state, m: null, ts: normalizeFrameTs(player) };
      const fPayload = JSON.stringify({ t: "f", p: [sFlat] });
      for (const [otherId, other] of room) {
        if (otherId === id) continue;
        if (other.ws.readyState === WebSocket.OPEN) {
          other.ws.send(fPayload);
        }
      }

    return true;
  }
  if (message.t === "s") {
      const player = room.get(id);
      if (player) {
        player.lastFrame = message;
        if (message.a) player.lastA = message.a;
        if (message.m) player.lastM = message.m;
        if (!player.joined) {
          player.joined = true;
          if (!player.place) player.place = currentRegion;
          const lateAdd = JSON.stringify({
            t: "roster",
            add: [{
              id,
              char: charId,
              name: char.name,
              user: account.username,
              place: player.place,
              look: player.look ?? char?.look ?? null,
              party: player.party ?? null,
              ti: wornTitleFor(charId),
            }],
          });
          for (const [otherId, other] of room) {
            if (otherId !== id && other.ws.readyState === WebSocket.OPEN) {
              other.ws.send(lateAdd);
            }
          }
        }
      }
      const sFrame = {
        id,
        a: message.a,
        m: message.m ?? null,
        ts: normalizeFrameTs(player, message.ts),
        ...(message.mt !== undefined ? { mt: message.mt } : {}),
        ...(message.v !== undefined ? { v: message.v } : {}),
        ...(message.b ? { b: message.b } : {}),
        ...(message.outs ? { outs: message.outs } : {}),
        ...(message.fx ? { fx: message.fx } : {}),
        ...(message.dz ? { dz: message.dz } : {}),
        ...(message.mv ? { mv: message.mv } : {}),
        ...(message.nb ? { nb: message.nb } : {}),
      };
      const fPayload = JSON.stringify({ t: "f", p: [sFrame] });
      for (const [otherId, other] of room) {
        if (otherId === id) continue;
        if (other.ws.readyState === WebSocket.OPEN) {
          other.ws.send(fPayload);
        }
      }

      if (Array.isArray(message.a) && message.a.length >= 2) {
        const posX = Number(message.a[0]);
        const posZ = Number(message.a[2] !== undefined ? message.a[2] : message.a[1]);
        const myParty = findActiveParty(id);
        if (myParty) {
          const member = myParty.members.find((entry) => entry.id === id);
          if (member) {
            member.place = player?.place || currentRegion;
            member.at = [posX, posZ];
            member.followTo = null;
          }
          if (myParty.leader === id) {
            myParty.region = currentRegion;
            for (const mate of myParty.members) {
              if (mate.id === id || mate.place === currentRegion || mate.followTo === currentRegion) continue;
              mate.followTo = currentRegion;
              if (mate.ws.readyState === WebSocket.OPEN) {
                mate.ws.send(JSON.stringify({
                  t: "party",
                  op: "tele",
                  auto: true,
                  from: id,
                  name: char.name,
                  label: "Party leader",
                  key: currentRegion,
                  place: currentRegion,
                  x: posX,
                  z: posZ,
                }));
              }
            }
          }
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
          const targetChannel = activePty?.ch ?? channel;
          const targetEventId = activePty?.eventId ?? eventId;
          if (activePty) {
            const mem = activePty.members.find(m => m.id === id);
            if (mem) mem.place = targetRegion;
            if (activePty.leader === id) activePty.region = targetRegion;
            broadcastPartyState(activePty);
          }
          const prevPlayer = room.get(id);
          room.delete(id);
          const outMsg = JSON.stringify({ t: "roster", del: [id], out: [id], o: [id] });
          for (const [, other] of room) {
            if (other.ws.readyState === WebSocket.OPEN) other.ws.send(outMsg);
          }
          currentRegion = targetRegion;
          channel = targetChannel;
          eventId = targetEventId;
          room = roomFor(currentRegion, channel, eventId);
          ctx.currentRegion = currentRegion;
          ctx.room = room;
          ctx.channel = channel;
          ctx.eventId = eventId;
          const preservedLook = prevPlayer?.look ?? prevPlayer?.state?.look ?? char?.look ?? null;
          const preservedParty = prevPlayer?.party ?? prevPlayer?.state?.party ?? null;
          const playerEntry = {
            id,
            ws,
            char,
            joined: prevPlayer?.joined ?? true,
            place: currentRegion,
            look: preservedLook,
            party: preservedParty,
            state: prevPlayer?.state ?? null,
            lastA: prevPlayer?.lastA,
            lastM: prevPlayer?.lastM,
            tsOffset: prevPlayer?.tsOffset,
            lastSentTs: prevPlayer?.lastSentTs,
          };
          room.set(id, playerEntry);
          const roomRoster = [...room.entries()].filter(([otherId]) => otherId !== id).map(([otherId, other]) => ({
            id: otherId,
            char: other.char?.id,
            name: other.char?.name,
            user: other.char?.user,
            place: other.place || other.state?.place || currentRegion,
            look: other.look ?? other.state?.look ?? null,
            party: other.party ?? other.state?.party ?? null,
            ti: wornTitleFor(other.char?.id),
          }));
          ws.send(JSON.stringify({ t: "roster", add: roomRoster }));
          for (const [otherId, other] of room) {
            if (otherId === id) continue;
            const otherA = other.lastA || other.state?.a || other.join?.a;
            if (otherA) {
              ws.send(JSON.stringify({ t: "f", p: [{ id: otherId, a: otherA, m: other.lastM || other.state?.m || other.join?.m || null, ts: normalizeFrameTs(other) }] }));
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
          const inMsg = JSON.stringify({
            t: "roster",
            add: [{ id, char: char.id, name: char.name, user: account.username, place: currentRegion, look: preservedLook, party: preservedParty, ti: wornTitleFor(charId) }],
          });
          const inPoseMsg = playerEntry.lastA ? JSON.stringify({
            t: "f",
            p: [{ id, a: playerEntry.lastA, m: playerEntry.lastM ?? null, ts: normalizeFrameTs(playerEntry) }],
          }) : null;
          for (const [otherId, other] of room) {
            if (otherId !== id && other.ws.readyState === WebSocket.OPEN) {
              other.ws.send(inMsg);
              if (inPoseMsg) other.ws.send(inPoseMsg);
            }
          }
        }
        return true;
      }


  return true;
}
