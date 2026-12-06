import crypto from "node:crypto";
import { WebSocket } from "ws";
import { friends, activeDuels, pendingDuels, activeParties, pendingPartyInvites, pendingSocialInvites, activeTrades, saves, sbases, homeLeases, homeLayouts, homeStations, homeJobs, daycareState, saveMap, users, rooms, battles, trades, sqlite } from "../state.js";
import { findActiveDuel, findActiveParty, broadcastPartyState, findActiveTrade, broadcastToRoom } from "../rooms.js";
import { GAME_DAY_MS } from "../config.js";
import { recordClassDuelOutcome } from "./battle.js";

function homeLeaseForClient(homeId, lease) {
  return {
    home: homeId,
    district: lease.district || "kanto",
    rent: lease.rent || 100,
    fund: Number.isSafeInteger(lease.fund) ? lease.fund : 0,
    access: ["open", "friends", "locked"].includes(lease.access) ? lease.access : "open",
    guests: Array.isArray(lease.guests) ? lease.guests : [],
  };
}

function sendHomeMine(ws, charId) {
  const leases = [];
  for (const [homeId, lease] of homeLeases) {
    if (lease.charId === charId) leases.push(homeLeaseForClient(homeId, lease));
  }
  ws.send(JSON.stringify({ t: "home", op: "mine", leases }));
}

function sendHomeDoors(room) {
  const doors = [...homeLeases].map(([homeId, lease]) => [
    homeId,
    lease.name || lease.charName || "Trainer Home",
    lease.access || "open",
  ]);
  const packet = JSON.stringify({ t: "home", op: "doors", list: doors });
  for (const player of room.values()) {
    if (player.ws.readyState === WebSocket.OPEN) player.ws.send(packet);
  }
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

function sendHomeJobs(ws, charId) {
  const list = [...homeJobs.values()].filter(job => job.charId === charId);
  ws.send(JSON.stringify({ t: "home", op: "jobs", list }));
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

function trainingValue(job, now) {
  const duration = Math.max(1, job.due - job.since);
  const progress = Math.max(0, Math.min(1, (now - job.since) / duration));
  return Math.min(10, job.trainStart + (10 - job.trainStart) * progress);
}

function trainingCost(job, now) {
  const days = Math.min(job.days, Math.max(0, Math.ceil((now - job.since) / GAME_DAY_MS)));
  return days * job.price;
}

function homeTrainingValues(mon) {
  if (mon.train !== undefined && (!Array.isArray(mon.train) || mon.train.length > 6)) return null;
  const values = Array.from({ length: 6 }, (_, index) => {
    const value = Array.isArray(mon.train) ? mon.train[index] : undefined;
    if (value === undefined) return 0;
    if (typeof value !== "number" || !Number.isFinite(value)) return null;
    return Math.max(0, Math.min(10, value));
  });
  return values.some(value => value === null) ? null : values;
}

function sanitizeDuelMods(value) {
  if (value === undefined || value === null) return {};
  if (typeof value !== "object" || Array.isArray(value)) return null;

  const entries = Object.entries(value);
  if (entries.length > 128) return null;

  const mods = Object.create(null);
  for (const [key, amount] of entries) {
    if (!/^[A-Za-z][A-Za-z0-9_]{0,47}$/.test(key) || typeof amount !== "number" || !Number.isFinite(amount) || Math.abs(amount) > 1000) {
      return null;
    }
    mods[key] = amount;
  }
  return mods;
}

const SEAM_ID_OFFSET = 2 ** 40;

function findSocialTarget(ctxRoom, to, username = "") {
  const userLower = String(username ?? "").trim().toLowerCase();
  const rawNum = Number(to);
  const normalizedNum = Number.isFinite(rawNum) && rawNum >= SEAM_ID_OFFSET ? rawNum - SEAM_ID_OFFSET : rawNum;
  const targetStr = String(to ?? "").trim();

  const matchInRoom = (candidateRoom) => {
    if (!candidateRoom) return null;
    if (Number.isFinite(normalizedNum) && normalizedNum > 0) {
      const direct = candidateRoom.get(normalizedNum) ?? candidateRoom.get(String(normalizedNum));
      if (direct) return direct;
    }
    if (targetStr) {
      const byKey = candidateRoom.get(targetStr);
      if (byKey) return byKey;
    }
    for (const [playerId, player] of candidateRoom) {
      if (!player) continue;
      if (Number.isFinite(normalizedNum) && normalizedNum > 0 && (playerId === normalizedNum || player.id === normalizedNum)) {
        return player;
      }
      if (targetStr && (player.char?.id === targetStr || player.char?.name === targetStr)) {
        return player;
      }
      if (userLower && player.char?.user?.toLowerCase() === userLower) {
        return player;
      }
    }
    return null;
  };

  const local = matchInRoom(ctxRoom);
  if (local) return local;

  for (const [, candidateRoom] of rooms) {
    if (candidateRoom === ctxRoom) continue;
    const found = matchInRoom(candidateRoom);
    if (found) return found;
  }
  return null;
}

function processSocial(ctx, message) {

  const type = message.t;
  if (!["friends", "duel", "party", "invite", "answer", "trade", "sbase", "home"].includes(type)) return false;

  const { ws, char, account, id, charId } = ctx;
  const room = ctx.room;
  const currentRegion = ctx.currentRegion;

      if (type === "friends") {
        const player = room.get(id);
        if (Array.isArray(message.users) && player) {
          player.friendUsers = message.users.map((u) => String(u).toLowerCase());
        }
        ws.send(JSON.stringify({ t: "friends", users: player?.friendUsers ?? [] }));
        return;
      }


      if (type === "duel" && message.op === "challenge") {
        const target = findSocialTarget(room, message.to, message.user);
        if (!target || target.ws.readyState !== WebSocket.OPEN || target.id === id) {
          ws.send(JSON.stringify({ t: "duel", op: "answer", id: message.to ?? "", name: String(message.user ?? ""), ok: false }));
          ws.send(JSON.stringify({ t: "duel", op: "cancelled", why: "offline" }));
          return;
        }
        const challengeId = crypto.randomBytes(8).toString("hex");
        pendingDuels.set(challengeId, { from: id, to: target.id, at: Date.now(), rules: message.rules ?? {} });
        target.ws.send(JSON.stringify({ t: "duel", op: "challenged", id: challengeId, from: id, name: char.name, user: account.username, rules: message.rules ?? {} }));
        return;
      }
      if (type === "duel" && message.op === "answer") {
        const challengeId = String(message.id ?? "");
        const pending = pendingDuels.get(challengeId);
        if (!pending || pending.to !== id || Date.now() - pending.at > 60_000) {
          pendingDuels.delete(challengeId);
          ws.send(JSON.stringify({ t: "duel", op: "cancelled", why: "expired" }));
          return;
        }
        pendingDuels.delete(challengeId);
        const challenger = findSocialTarget(room, pending.from);
        if (challenger?.ws.readyState === WebSocket.OPEN) {
          challenger.ws.send(JSON.stringify({ t: "duel", op: "answer", id: challengeId, from: id, name: char.name, ok: message.ok === true, rules: pending.rules }));
        }
        if (message.ok === true && challenger?.ws.readyState === WebSocket.OPEN) {
          const duelId = challengeId;
          const activeDuel = {
            id: duelId,
            p1: { id: pending.from, ws: challenger.ws, char: challenger.char, ready: false, team: [], mods: {} },
            p2: { id, ws, char, ready: false, team: [], mods: {} },
            rules: pending.rules,
            at: Date.now(),
          };
          activeDuels.set(duelId, activeDuel);

          challenger.ws.send(JSON.stringify({
            t: "duel",
            op: "start",
            id: duelId,
            foe: id,
            name: char.name,
            rules: pending.rules,
            first: 1,
          }));
          ws.send(JSON.stringify({
            t: "duel",
            op: "start",
            id: duelId,
            foe: pending.from,
            name: challenger.char.name,
            rules: pending.rules,
            first: 0,
          }));
        }
        return;
      }
      if (type === "duel") {
        const duelId = String(message.id ?? "");
        const active = activeDuels.get(duelId) || findActiveDuel(id)?.duel;

        if (message.op === "ready" && active) {
          const me = active.p1.id === id ? active.p1 : active.p2;
          const mods = sanitizeDuelMods(message.mods);
          if (!mods) {
            console.warn(`[DUEL] Rejected invalid battle modifiers from ${char?.name || id}`);
            ws.send(JSON.stringify({ t: "duel", op: "cancelled", id: active.id, why: "invalid-modifiers" }));
            return;
          }
          me.ready = true;
          me.team = Array.isArray(message.team) ? message.team : [];
          me.mods = mods;
          if (active.p1.ready && active.p2.ready) {
            if (active.p1.ws.readyState === WebSocket.OPEN) {
              active.p1.ws.send(JSON.stringify({ t: "duel", op: "whistle", id: active.id, mods: active.p2.mods ?? {} }));
            }
            if (active.p2.ws.readyState === WebSocket.OPEN) {
              active.p2.ws.send(JSON.stringify({ t: "duel", op: "whistle", id: active.id, mods: active.p1.mods ?? {} }));
            }
          }
          return;
        }

        if (message.op === "d" && active) {
          const foe = active.p1.id === id ? active.p2 : active.p1;
          if (foe.ws.readyState === WebSocket.OPEN) {
            foe.ws.send(JSON.stringify({ t: "duel", op: "d", id: active.id, p: message.p }));
          }
          return;
        }

        if (message.op === "hp" && active) {
          const foe = active.p1.id === id ? active.p2 : active.p1;
          if (foe.ws.readyState === WebSocket.OPEN) {
            foe.ws.send(JSON.stringify({ t: "duel", ...message, id: active.id }));
          }
          return;
        }

        if (message.op === "end" && active) {
          activeDuels.delete(active.id);
          const me = active.p1.id === id ? active.p1 : active.p2;
          const foe = active.p1.id === id ? active.p2 : active.p1;
          const iWon = message.why === "won";
          const winner = iWon ? me : foe;
          const loser = iWon ? foe : me;

          const battleRecord = {
            id: active.id,
            winner: winner.char.name,
            loser: loser.char.name,
            rules: active.rules,
            at: Date.now(),
          };
          battles.set(active.id, battleRecord);
          saveMap("battles", battles);

          if (winner.ws.readyState === WebSocket.OPEN) {
            winner.ws.send(JSON.stringify({ t: "duel", op: "over", id: active.id, result: "won" }));
          }
          if (loser.ws.readyState === WebSocket.OPEN) {
            loser.ws.send(JSON.stringify({ t: "duel", op: "over", id: active.id, result: "lost" }));
          }
          recordClassDuelOutcome(ctx, winner.char?.id, loser.char?.id);

          const wager = Number(active.rules?.wager || 0);
          if (wager > 0) {
            if (winner.ws.readyState === WebSocket.OPEN) {
              winner.ws.send(JSON.stringify({ t: "settled", id: active.id, why: "duel", delta: { money: wager }, rev: Date.now() }));
            }
            if (loser.ws.readyState === WebSocket.OPEN) {
              loser.ws.send(JSON.stringify({ t: "settled", id: active.id, why: "duel", delta: { money: -wager }, rev: Date.now() }));
            }
          }
          return;
        }

        if ((message.op === "confront" || message.op === "arrest") && message.to) {
          const target = findSocialTarget(room, message.to, message.user);
          if (target?.ws.readyState === WebSocket.OPEN) {
            target.ws.send(JSON.stringify({ t: "duel", op: message.op, from: id, to: target.id }));
          }
          return;
        }

        if (message.op === "cancel") {
          const pending = [...pendingDuels.entries()].find(([, d]) => d.from === id || d.to === id);
          if (pending) {
            pendingDuels.delete(pending[0]);
            const otherId = pending[1].from === id ? pending[1].to : pending[1].from;
            const other = findSocialTarget(room, otherId);
            if (other?.ws.readyState === WebSocket.OPEN) {
              other.ws.send(JSON.stringify({ t: "duel", op: "cancelled", id: pending[0], why: "cancelled" }));
            }
          }
          if (active) {
            const foe = active.p1.id === id ? active.p2 : active.p1;
            if (foe.ws.readyState === WebSocket.OPEN) {
              foe.ws.send(JSON.stringify({ t: "duel", op: "over", id: active.id, result: "won" }));
            }
          }
          return;
        }
      }
      if (type === "party") {
        if (message.op === "sign") {
          let pty = findActiveParty(id);
          if (!pty) {
            const partyId = "pty" + crypto.randomBytes(6).toString("hex");
            pty = {
              id: partyId,
              leader: id,
              region: currentRegion,
              ad: message.ad ?? null,
              members: [
                { id, charId: char.id, name: char.name, user: account.username, place: currentRegion, ws },
              ],
            };
            activeParties.set(partyId, pty);
            broadcastPartyState(pty);
          } else if (pty.leader === id) {
            pty.ad = message.ad ?? null;
            broadcastPartyState(pty);
          }
          return;
        }
        if (message.op === "join") {
          if (findActiveParty(id)) return;
          const target = String(message.to ?? "");
          let pty = activeParties.get(target);
          if (!pty) {
            for (const p of activeParties.values()) {
              const leaderMember = p.members.find(m => m.id === p.leader);
              if (String(p.leader) === target || leaderMember?.user?.toLowerCase() === target.toLowerCase() || leaderMember?.name === target) {
                pty = p;
                break;
              }
            }
          }
          if (!pty) return;
          if (pty.ad?.pw && pty.ad.pw !== message.pw) {
            ws.send(JSON.stringify({ t: "sys", text: "Incorrect party password." }));
            return;
          }
          const maxSize = Number(pty.ad?.size) || 6;
          if (pty.members.length >= maxSize) {
            ws.send(JSON.stringify({ t: "sys", text: "That party is full." }));
            return;
          }
          const member = { id, charId: char.id, name: char.name, user: account.username, place: currentRegion, ws };
          pty.members.push(member);
          broadcastPartyState(pty);
          return;
        }
        if (message.op === "invite") {
          const targetId = String(message.to ?? "");
          const target = findSocialTarget(room, message.to, message.user);
          if (!target || target.ws.readyState !== WebSocket.OPEN || target.id === id) {
            ws.send(JSON.stringify({ t: "party", op: "answer", id: targetId, ok: false, name: String(message.user ?? "") }));
            return;
          }
          const inviteId = crypto.randomBytes(8).toString("hex");
          pendingPartyInvites.set(inviteId, { from: id, to: target.id, at: Date.now(), ad: message.ad ?? null });
          target.ws.send(JSON.stringify({ t: "party", op: "invite", id: inviteId, from: id, name: char.name, user: account.username }));
          return;
        }

        if (message.op === "answer") {
          const inviteId = String(message.id ?? "");
          const invite = pendingPartyInvites.get(inviteId);
          if (!invite || invite.to !== id || Date.now() - invite.at > 60_000) {
            pendingPartyInvites.delete(inviteId);
            return;
          }
          pendingPartyInvites.delete(inviteId);
          const leader = findSocialTarget(room, invite.from);
          const accepted = message.ok === true && leader?.ws.readyState === WebSocket.OPEN;
          if (leader?.ws.readyState === WebSocket.OPEN) {
            leader.ws.send(JSON.stringify({ t: "party", op: "answer", id, from: id, name: char.name, ok: accepted }));
          }
          if (accepted) {
            let pty = findActiveParty(invite.from);
            if (!pty) {
              const partyId = "pty" + crypto.randomBytes(6).toString("hex");
              pty = {
                id: partyId,
                leader: invite.from,
                region: currentRegion,
                ...(invite.ad ? { ad: invite.ad } : {}),
                members: [
                  { id: invite.from, charId: leader.char.id, name: leader.char.name, user: leader.char.user, place: leader.place || currentRegion, ws: leader.ws },
                  { id, charId: char.id, name: char.name, user: account.username, place: currentRegion, ws },
                ],
              };
              activeParties.set(partyId, pty);
            } else {
              if (!pty.members.some(m => m.id === id)) {
                const member = { id, charId: char.id, name: char.name, user: account.username, place: currentRegion, ws };
                pty.members.push(member);
                broadcastPartyState(pty);
                return;
              }
            }
            broadcastPartyState(pty);
          }
          return;
        }

        if (message.op === "job") {
          const pty = findActiveParty(id);
          if (pty) {
            const jobMsg = JSON.stringify({ t: "party", op: "job", id: message.id, from: id });
            for (const m of pty.members) {
              if (m.id !== id && m.ws.readyState === WebSocket.OPEN) m.ws.send(jobMsg);
            }
          }
          return;
        }

        if (message.op === "tele") {
          const pty = findActiveParty(id);
          if (pty) {
            const teleMsg = JSON.stringify({ t: "party", op: "tele", ...message, auto: false, from: id });
            for (const m of pty.members) {
              if (m.id !== id && m.ws.readyState === WebSocket.OPEN) m.ws.send(teleMsg);
            }
          }
          return;
        }

        if (message.op === "teleok") {
          const pty = findActiveParty(id);
          if (pty) {
            const target = pty.members.find(m => m.id === message.to);
            if (target && target.ws.readyState === WebSocket.OPEN) {
              target.ws.send(JSON.stringify({ t: "party", op: "teleok", from: id, ok: message.ok }));
            }
          }
          return;
        }

        if (message.op === "leave") {
          const pty = findActiveParty(id);
          if (pty) {
            pty.members = pty.members.filter(m => m.id !== id);
            ws.send(JSON.stringify({ t: "party", op: "state", leader: null, members: [] }));
            if (pty.members.length === 0) {
              activeParties.delete(pty.id);
            } else {
              if (pty.leader === id) pty.leader = pty.members[0].id;
              broadcastPartyState(pty);
            }
          }
          return;
        }

        if (message.op === "kick") {
          const pty = findActiveParty(id);
          if (pty && pty.leader === id) {
            const target = pty.members.find(m => m.id === message.who || m.user === message.user);
            if (target) {
              pty.members = pty.members.filter(m => m.id !== target.id);
              if (target.ws.readyState === WebSocket.OPEN) {
                target.ws.send(JSON.stringify({ t: "party", op: "state", leader: null, members: [] }));
              }
              broadcastPartyState(pty);
            }
          }
          return;
        }
      }
      if (type === "invite") {
        const target = findSocialTarget(room, message.to, message.user);
        const kind = message.kind === "battle" ? "battle" : "trade";
        if (!target || target.ws.readyState !== WebSocket.OPEN || target.id === id) {
          ws.send(JSON.stringify({ t: "answer", id: message.to ?? "", name: String(message.user ?? ""), kind, ok: false }));
          return;
        }
        const inviteKey = `${id}:${target.id}:${kind}`;
        pendingSocialInvites.set(inviteKey, { from: id, to: target.id, kind, at: Date.now() });
        target.ws.send(JSON.stringify({ t: "invite", id, name: char.name, kind }));
        return;
      }
      if (type === "answer") {
        const from = String(message.id ?? "");
        const prefix = `${from}:${id}:`;
        const entry = [...pendingSocialInvites.entries()].find(([key, invite]) => key.startsWith(prefix) && invite.to === id && Date.now() - invite.at < 60_000);
        if (!entry) return;
        const [inviteKey, invite] = entry;
        pendingSocialInvites.delete(inviteKey);
        const target = findSocialTarget(room, invite.from);
        const accepted = message.ok === true && target?.ws.readyState === WebSocket.OPEN;
        const answer = { t: "answer", id, name: char.name, kind: invite.kind, ok: accepted };
        target?.ws.send(JSON.stringify(answer));
        if (accepted) {
          target.ws.send(JSON.stringify({ t: "match", kind: invite.kind, with: id, name: char.name }));
          ws.send(JSON.stringify({ t: "match", kind: invite.kind, with: invite.from, name: target.char.name }));
          if (invite.kind === "trade") {
            const tradeId = "tr_" + crypto.randomBytes(6).toString("hex");
            activeTrades.set(tradeId, {
              id: tradeId,
              p1: { id: invite.from, charId: target.char.id, name: target.char.name, ws: target.ws, lot: {}, show: [], locked: false, confirmed: false, rev: null },
              p2: { id, charId: char.id, name: char.name, ws, lot: {}, show: [], locked: false, confirmed: false, rev: null },
            });
            target.ws.send(JSON.stringify({ t: "trade", op: "open", id: tradeId, name: char.name }));
            ws.send(JSON.stringify({ t: "trade", op: "open", id: tradeId, name: target.char.name }));
          }
        }
        return;
      }
      if (type === "trade") {
        const session = findActiveTrade(id);
        if (!session) {
          ws.send(JSON.stringify({ t: "trade", op: "closed", why: "left" }));
          return;
        }
        const { trade, me, other } = session;

        if (message.op === "offer") {
          me.lot = message.lot || {};
          me.show = message.show || [];
          trade.p1.locked = false;
          trade.p2.locked = false;
          trade.p1.confirmed = false;
          trade.p2.confirmed = false;

          if (other.ws.readyState === WebSocket.OPEN) {
            other.ws.send(JSON.stringify({
              t: "trade",
              op: "offer",
              side: "them",
              lot: me.lot,
              show: me.show,
            }));
          }
          const s = JSON.stringify({ t: "trade", op: "state", locked: [false, false], confirmed: [false, false] });
          ws.send(s);
          if (other.ws.readyState === WebSocket.OPEN) other.ws.send(s);
          return;
        }

        if (message.op === "lock" || message.op === "unlock") {
          me.locked = message.op === "lock";
          if (!me.locked) {
            trade.p1.confirmed = false;
            trade.p2.confirmed = false;
          }
          ws.send(JSON.stringify({
            t: "trade",
            op: "state",
            locked: [me.locked, other.locked],
            confirmed: [me.confirmed, other.confirmed],
          }));
          if (other.ws.readyState === WebSocket.OPEN) {
            other.ws.send(JSON.stringify({
              t: "trade",
              op: "state",
              locked: [other.locked, me.locked],
              confirmed: [other.confirmed, me.confirmed],
            }));
          }
          return;
        }

        if (message.op === "confirm") {
          if (me.locked && other.locked) {
            me.confirmed = true;
            me.rev = message.rev ?? 0;
            ws.send(JSON.stringify({
              t: "trade",
              op: "state",
              locked: [me.locked, other.locked],
              confirmed: [me.confirmed, other.confirmed],
            }));
            if (other.ws.readyState === WebSocket.OPEN) {
              other.ws.send(JSON.stringify({
                t: "trade",
                op: "state",
                locked: [other.locked, me.locked],
                confirmed: [other.confirmed, me.confirmed],
              }));
            }

            if (trade.p1.confirmed && trade.p2.confirmed) {
              const p1 = trade.p1;
              const p2 = trade.p2;
              activeTrades.delete(trade.id);

              const completedTrade = {
                id: trade.id,
                p1: { char: p1.charId, name: p1.name, lot: p1.lot },
                p2: { char: p2.charId, name: p2.name, lot: p2.lot },
                at: Date.now(),
              };
              trades.set(trade.id, completedTrade);
              saveMap("trades", trades);

              const p1Items = {};
              const p2Items = {};
              for (const [it, count] of Object.entries(p1.lot.items ?? {})) {
                p1Items[it] = (p1Items[it] || 0) - Number(count || 0);
                p2Items[it] = (p2Items[it] || 0) + Number(count || 0);
              }
              for (const [it, count] of Object.entries(p2.lot.items ?? {})) {
                p2Items[it] = (p2Items[it] || 0) - Number(count || 0);
                p1Items[it] = (p1Items[it] || 0) + Number(count || 0);
              }

              const delta1 = {
                money: Number(p2.lot.money || 0) - Number(p1.lot.money || 0),
                items: p1Items,
                take: p1.lot.mons ?? [],
                give: p2.show ?? [],
              };
              const delta2 = {
                money: Number(p1.lot.money || 0) - Number(p2.lot.money || 0),
                items: p2Items,
                take: p2.lot.mons ?? [],
                give: p1.show ?? [],
              };

              const closedDone = JSON.stringify({ t: "trade", op: "closed", why: "done" });
              p1.ws.send(closedDone);
              p2.ws.send(closedDone);

              p1.ws.send(JSON.stringify({
                t: "settled",
                id: trade.id,
                why: `trade with ${p2.name}`,
                delta: delta1,
                rev: (p1.rev || 0) + 1,
              }));
              p2.ws.send(JSON.stringify({
                t: "settled",
                id: trade.id,
                why: `trade with ${p1.name}`,
                delta: delta2,
                rev: (p2.rev || 0) + 1,
              }));
            }
          }
          return;
        }

        if ((message.op === "confront" || message.op === "arrest") && message.to) {
          const target = findSocialTarget(room, message.to, message.user);
          if (target?.ws.readyState === WebSocket.OPEN) {
            target.ws.send(JSON.stringify({ t: "duel", op: message.op, from: id, to: target.id }));
          }
          return;
        }

        if (message.op === "cancel") {
          activeTrades.delete(trade.id);
          if (other.ws.readyState === WebSocket.OPEN) {
            other.ws.send(JSON.stringify({ t: "trade", op: "closed", why: "calledOff" }));
          }
          return;
        }
      }
      if (type === "sbase") {
        if (message.op === "list") {
          const baseList = [...sbases.values()].map(b => ({ ...b, mine: b.char === charId }));
          ws.send(JSON.stringify({ t: "sbase", op: "list", bases: baseList }));
          return;
        }
        if (message.op === "carve") {
          const base = {
            n: message.n,
            char: charId,
            name: char.name,
            user: account.username,
            theme: 0,
            tier: 1,
            decor: [],
          };
          sbases.set(String(message.n), base);
          saveMap("sbases", sbases);
          broadcastToRoom(currentRegion, { t: "sbase", op: "base", base: { ...base, mine: false } });
          ws.send(JSON.stringify({ t: "sbase", op: "base", base: { ...base, mine: true } }));
          ws.send(JSON.stringify({ t: "sbase", op: "mine", base: { ...base, mine: true } }));
          return;
        }
        if (message.op === "decor") {
          const base = [...sbases.values()].find(b => b.char === charId);
          if (base) {
            base.decor = message.layout || [];
            saveMap("sbases", sbases);
            broadcastToRoom(currentRegion, { t: "sbase", op: "base", base: { ...base, mine: false } });
          }
          return;
        }
        if (message.op === "close") {
          const base = [...sbases.values()].find(b => b.char === charId);
          if (base) {
            sbases.delete(String(base.n));
            saveMap("sbases", sbases);
            broadcastToRoom(currentRegion, { t: "sbase", op: "gone", n: base.n });
          }
          return;
        }
        for (const [otherId, other] of room) {
          if (otherId !== id && other.ws.readyState === WebSocket.OPEN) {
            other.ws.send(JSON.stringify({ t: "sbase", id, ...message }));
          }
        }
        return;
      }

      if (type === "home") {
        const op = message.op;
        if (op === "doors") {
          const doorsList = [];
          for (const [homeId, lease] of homeLeases) {
            doorsList.push([homeId, lease.name || lease.charName || "Trainer Home", lease.access || "open"]);
          }
          ws.send(JSON.stringify({ t: "home", op: "doors", list: doorsList }));
          return;
        }
        if (op === "market") {
          ws.send(JSON.stringify({
            t: "home",
            op: "market",
            rates: [["kanto", 1000], ["johto", 1000], ["hoenn", 1200], ["sinnoh", 1200]],
            cap: 3,
          }));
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
        if (op === "fund") {
          const homeId = String(message.home || "");
          const lease = homeLeases.get(homeId);
          const amount = message.n;
          if (!lease || lease.charId !== charId) {
            ws.send(JSON.stringify({ t: "home", op: "no", text: "You do not own that home." }));
            return;
          }
          if (!Number.isSafeInteger(amount) || amount <= 0) {
            ws.send(JSON.stringify({ t: "home", op: "no", text: "Enter a valid amount for the rent fund." }));
            return;
          }
          const key = `${charId}:MAIN`;
          const save = saves.get(key);
          if (!save?.data || !Number.isSafeInteger(message.rev) || save.rev !== message.rev) {
            ws.send(JSON.stringify({ t: "home", op: "no", text: "Your saved game changed. Please reconnect and try again." }));
            return;
          }
          const data = structuredClone(save.data);
          data.progress = data.progress && typeof data.progress === "object" ? data.progress : {};
          const money = Number(data.progress.money ?? 0);
          const fund = Number.isSafeInteger(lease.fund) ? lease.fund : 0;
          if (!Number.isSafeInteger(money) || money < amount) {
            ws.send(JSON.stringify({ t: "home", op: "no", text: "There is not enough money for that rent-fund payment." }));
            return;
          }
          if (!Number.isSafeInteger(fund + amount)) {
            ws.send(JSON.stringify({ t: "home", op: "no", text: "The rent fund cannot hold a larger balance." }));
            return;
          }
          if (!Number.isSafeInteger(save.rev + 1)) {
            ws.send(JSON.stringify({ t: "home", op: "no", text: "Your save cannot accept another update right now." }));
            return;
          }
          data.progress.money = money - amount;
          const rev = save.rev + 1;
          const nextSaves = new Map(saves);
          nextSaves.set(key, { ...save, data, rev, savedAt: Date.now() });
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
          if (!lease || lease.charId !== charId) {
            ws.send(JSON.stringify({ t: "home", op: "no", text: "You do not own that home." }));
            return;
          }
          if (!["open", "friends", "locked"].includes(message.mode)) {
            ws.send(JSON.stringify({ t: "home", op: "no", text: "That home access setting is invalid." }));
            return;
          }
          const nextLeases = new Map(homeLeases);
          nextLeases.set(homeId, { ...lease, access: message.mode });
          sqlite.db.transaction(() => sqlite.set("home-leases", Object.fromEntries(nextLeases)))();
          homeLeases.set(homeId, nextLeases.get(homeId));
          sendHomeMine(ws, charId);
          sendHomeDoors(room);
          return;
        }
        if (op === "job") {
          const act = message.act;
          const homeId = String(message.home || "");
          const lease = homeLeases.get(homeId);
          if (act === "offer") {
            if (!lease || lease.charId !== charId) {
              ws.send(JSON.stringify({ t: "home", op: "no", text: "You do not own that home." }));
              return;
            }
            const price = message.price;
            if (price !== null && (!Number.isSafeInteger(price) || price <= 0 || price > 1_000_000)) {
              ws.send(JSON.stringify({ t: "home", op: "no", text: "Enter a valid training price per game day." }));
              return;
            }
            const station = { ...(homeStations.get(homeId) || {}) };
            if (price === null) delete station.offer;
            else station.offer = price;
            homeStations.set(homeId, station);
            saveMap("home-stations", homeStations);
            ws.send(JSON.stringify({ t: "home", op: "stations", home: homeId, s: station }));
            return;
          }
          if (act === "leave") {
            const station = homeStations.get(homeId);
            const price = station?.offer;
            const requestPrice = message.price;
            const ref = message.mon;
            const stat = message.stat;
            if (!lease || lease.charId === charId || !Number.isSafeInteger(price) || price <= 0 || requestPrice !== price) {
              ws.send(JSON.stringify({ t: "home", op: "no", text: "That training business is not taking Pokémon right now." }));
              return;
            }
            if (!ref || !["party", "box"].includes(ref.from) || !Number.isSafeInteger(ref.i) || ref.i < 0
              || !Number.isSafeInteger(stat) || stat < 0 || stat > 5) {
              ws.send(JSON.stringify({ t: "home", op: "no", text: "That Pokémon or training stat is invalid." }));
              return;
            }
            const key = `${charId}:MAIN`;
            const save = saves.get(key);
            if (!save?.data || !Number.isSafeInteger(message.rev) || save.rev !== message.rev) {
              ws.send(JSON.stringify({ t: "home", op: "no", text: "Your saved game changed. Please reconnect and try again." }));
              return;
            }
            const data = structuredClone(save.data);
            const field = ref.from === "party" ? "party" : "box";
            const list = Array.isArray(data[field]) ? data[field] : [];
            let monIndex = ref.i;
            if (typeof ref.uid === "string" && list[monIndex]?.uid !== ref.uid) {
              monIndex = list.findIndex(mon => mon?.uid === ref.uid);
            }
            const mon = list[monIndex];
            if (!mon || mon.egg !== undefined || mon.national !== ref.national || mon.level !== ref.level
              || ref.from === "party" && list.length <= 1) {
              ws.send(JSON.stringify({ t: "home", op: "no", text: "That Pokémon is no longer available to train." }));
              return;
            }
            const train = homeTrainingValues(mon);
            if (!train) {
              ws.send(JSON.stringify({ t: "home", op: "no", text: "That Pokémon has invalid training data and cannot be sent." }));
              return;
            }
            const trainStart = train[stat];
            if (trainStart >= 10) {
              ws.send(JSON.stringify({ t: "home", op: "no", text: "That stat is already fully trained." }));
              return;
            }
            const duration = Math.ceil((10 - trainStart) / 10 * 7 * GAME_DAY_MS);
            const days = Math.max(1, Math.ceil(duration / GAME_DAY_MS));
            const paid = price * days;
            const ownerSaveKey = `${lease.charId}:MAIN`;
            const ownerSave = saves.get(ownerSaveKey);
            const money = Number(data.progress?.money ?? 0);
            if (!ownerSave?.data || !Number.isSafeInteger(money) || money < paid || !Number.isSafeInteger(paid)) {
              ws.send(JSON.stringify({ t: "home", op: "no", text: "The trainer or their business cannot accept payment right now." }));
              return;
            }
            data.progress = data.progress && typeof data.progress === "object" ? data.progress : {};
            data.progress.money = money - paid;
            const now = Date.now();
            const id = crypto.randomBytes(12).toString("hex");
            const job = {
              id,
              charId,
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
              mon: list.splice(monIndex, 1)[0],
            };
            const rev = save.rev + 1;
            if (!Number.isSafeInteger(rev)) {
              ws.send(JSON.stringify({ t: "home", op: "no", text: "Your save cannot accept another update right now." }));
              return;
            }
            const nextSaves = new Map(saves);
            nextSaves.set(key, { ...save, data, rev, savedAt: now });
            const nextJobs = new Map(homeJobs);
            nextJobs.set(id, job);
            commitHomeJobChanges(nextSaves, nextJobs);
            ws.send(JSON.stringify({
              t: "settled",
              id: `home-job-leave:${id}`,
              why: "home training",
              delta: { money: -paid, take: [{ from: ref.from, i: monIndex, ...(job.mon.uid ? { uid: job.mon.uid } : {}) }] },
              rev,
              quiet: true,
            }));
            sendHomeJobs(ws, charId);
            return;
          }
          if (act === "back") {
            const id = String(message.id || "");
            const job = homeJobs.get(id);
            if (!job || job.charId !== charId) {
              ws.send(JSON.stringify({ t: "home", op: "no", text: "That training job could not be found." }));
              return;
            }
            if (!job.mon || !Number.isSafeInteger(job.stat) || job.stat < 0 || job.stat > 5
              || !Number.isSafeInteger(job.paid) || !Number.isSafeInteger(job.price) || job.price <= 0
                || !Number.isSafeInteger(job.days) || job.days <= 0 || job.paid !== job.price * job.days
                || !Number.isSafeInteger(job.since) || !Number.isSafeInteger(job.due) || job.due <= job.since
                || typeof job.trainStart !== "number" || !Number.isFinite(job.trainStart) || job.trainStart < 0 || job.trainStart > 10
                || typeof job.ownerCharId !== "string" || !job.ownerCharId) {
              ws.send(JSON.stringify({ t: "home", op: "no", text: "That training job has invalid saved data." }));
              return;
            }
            const key = `${charId}:MAIN`;
            const save = saves.get(key);
            if (!save?.data || !Number.isSafeInteger(message.rev) || save.rev !== message.rev) {
              ws.send(JSON.stringify({ t: "home", op: "no", text: "Your saved game changed. Please reconnect and try again." }));
              return;
            }
            const now = Date.now();
            const earned = trainingCost(job, now);
            const refund = job.paid - earned;
            const data = structuredClone(save.data);
            data.progress = data.progress && typeof data.progress === "object" ? data.progress : {};
            const money = Number(data.progress.money ?? 0);
            if (!Number.isSafeInteger(money) || !Number.isSafeInteger(money + refund)) {
              ws.send(JSON.stringify({ t: "home", op: "no", text: "Your saved balance cannot accept this refund." }));
              return;
            }
            const mon = structuredClone(job.mon);
            const train = homeTrainingValues(mon);
            if (!train) {
              ws.send(JSON.stringify({ t: "home", op: "no", text: "That Pokémon has invalid training data and cannot be returned." }));
              return;
            }
            train[job.stat] = trainingValue(job, now);
            mon.train = train;
            data.progress.money = money + refund;
            data.party = Array.isArray(data.party) ? data.party : [];
            data.box = Array.isArray(data.box) ? data.box : [];
            (data.party.length < 6 ? data.party : data.box).push(mon);

            const nextSaves = new Map(saves);
            const rev = save.rev + 1;
            if (!Number.isSafeInteger(rev)) {
              ws.send(JSON.stringify({ t: "home", op: "no", text: "Your save cannot accept another update right now." }));
              return;
            }
            nextSaves.set(key, { ...save, data, rev, savedAt: now });
            const nextJobs = new Map(homeJobs);
            nextJobs.delete(id);
            const ownerKey = `${job.ownerCharId || ""}:MAIN`;
            const ownerSave = saves.get(ownerKey);
            let ownerRev;
            if (earned > 0) {
              if (!ownerSave?.data) {
                ws.send(JSON.stringify({ t: "home", op: "no", text: "The business owner save is unavailable; your Pokémon remains safe in training." }));
                return;
              }
              const ownerData = structuredClone(ownerSave.data);
              ownerData.progress = ownerData.progress && typeof ownerData.progress === "object" ? ownerData.progress : {};
              const ownerMoney = Number(ownerData.progress.money ?? 0);
              ownerRev = ownerSave.rev + 1;
              if (!Number.isSafeInteger(ownerMoney) || !Number.isSafeInteger(ownerMoney + earned) || !Number.isSafeInteger(ownerRev)) {
                ws.send(JSON.stringify({ t: "home", op: "no", text: "The business cannot accept its payment right now." }));
                return;
              }
              ownerData.progress.money = ownerMoney + earned;
              nextSaves.set(ownerKey, { ...ownerSave, data: ownerData, rev: ownerRev, savedAt: now });
            }
            commitHomeJobChanges(nextSaves, nextJobs);
            ws.send(JSON.stringify({
              t: "settled",
              id: `home-job-back:${id}`,
              why: "home training returned",
              delta: { money: refund, give: [mon] },
              rev,
              quiet: true,
            }));
            if (earned > 0 && ownerRev !== undefined) {
              const ownerPacket = JSON.stringify({
                t: "settled",
                id: `home-job-earned:${id}`,
                why: "home training business",
                delta: { money: earned },
                rev: ownerRev,
                quiet: true,
              });
              for (const player of room.values()) {
                if (player.char?.id === job.ownerCharId && player.ws.readyState === WebSocket.OPEN) player.ws.send(ownerPacket);
              }
            }
            sendHomeJobs(ws, charId);
            return;
          }
          ws.send(JSON.stringify({ t: "home", op: "no", text: "That training action is not available on this server." }));
          return;
        }
        if (op === "layout") {
          const homeId = String(message.home);
          if (homeLeases.get(homeId)?.charId !== charId) {
            ws.send(JSON.stringify({ t: "home", op: "no", text: "You do not own that home." }));
            return;
          }
          homeLayouts.set(homeId, message.layout || []);
          saveMap("home-layouts", homeLayouts);
          ws.send(JSON.stringify({ t: "home", op: "layout", home: homeId, layout: message.layout || [] }));
          return;
        }
        if (op === "stations") {
          const homeId = String(message.home);
          if (homeLeases.get(homeId)?.charId !== charId) {
            ws.send(JSON.stringify({ t: "home", op: "no", text: "You do not own that home." }));
            return;
          }
          homeStations.set(homeId, message.s || {});
          saveMap("home-stations", homeStations);
          ws.send(JSON.stringify({ t: "home", op: "stations", home: homeId, s: message.s || {} }));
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
          const settleId = "st_home_" + crypto.randomBytes(6).toString("hex");
          ws.send(JSON.stringify({
            t: "settled",
            id: settleId,
            why: "home lease",
            delta: { money: -rent },
            rev: Date.now(),
            quiet: true,
          }));
          sendHomeMine(ws, charId);
          return;
        }
        if (op === "invite") {
          if (homeLeases.get(String(message.home || ""))?.charId !== charId) {
            ws.send(JSON.stringify({ t: "home", op: "no", text: "You do not own that home." }));
            return;
          }
          const targetChar = String(message.to || "");
          for (const [, other] of room) {
            if ((other.char?.id === targetChar || other.char?.name === targetChar) && other.ws.readyState === WebSocket.OPEN) {
              other.ws.send(JSON.stringify({ t: "home", op: "invited", home: message.home, name: char.name }));
              break;
            }
          }
          return;
        }
        console.warn(`[WS HOME UNHANDLED OP] op='${op}' from ${char?.name || id}:`, JSON.stringify(message));
        ws.send(JSON.stringify({ t: "home", op: "no", text: "That Home action is not available on this server yet." }));
        return;
      }
}

export function handleSocial(ctx, message) {
  const type = message.t;
  if (!(type === "friends" || type === "duel" || type === "party" || type === "invite" || type === "answer" || type === "trade" || type === "sbase" || type === "home")) return false;
  processSocial(ctx, message);
  return true;
}
