import crypto from "node:crypto";
import { WebSocket } from "ws";
import { friends, activeDuels, pendingDuels, activeParties, pendingPartyInvites, pendingSocialInvites, activeTrades, sbases, daycareState, saveMap, users, rooms, battles, trades } from "../state.js";
import { findActiveDuel, findActiveParty, broadcastPartyState, findActiveTrade, broadcastToRoom } from "../rooms.js";
import { recordClassDuelOutcome } from "./battle.js";
import { handleHomeMessage } from "./homes.js";
import { syncPartyHost } from "./party-host.js";
import { hasBlockedUser } from "../utils.js";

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
        if (!target || target.ws.readyState !== WebSocket.OPEN || target.id === id || hasBlockedUser(target.char?.user, account.username)) {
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
            if (hasBlockedUser(target.char?.user, account.username)) {
              ws.send(JSON.stringify({ t: "sys", text: "This player does not accept requests from you." }));
            } else {
              target.ws.send(JSON.stringify({ t: "duel", op: message.op, from: id, to: target.id }));
            }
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
                { id, charId: char.id, name: char.name, user: account.username, place: room.get(id)?.place || currentRegion, ws },
              ],
            };
            activeParties.set(partyId, pty);
            broadcastPartyState(pty);
            syncPartyHost(pty, { room, reason: "party-sign" });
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
          const leader = pty.members.find((member) => member.id === pty.leader);
          if (hasBlockedUser(leader?.user, account.username)) {
            ws.send(JSON.stringify({ t: "sys", text: "This player does not accept requests from you." }));
            return;
          }
          if (pty.ad?.pw && pty.ad.pw !== message.pw) {
            ws.send(JSON.stringify({ t: "sys", text: "Incorrect party password." }));
            return;
          }
          const maxSize = Number(pty.ad?.size) || 6;
          if (pty.members.length >= maxSize) {
            ws.send(JSON.stringify({ t: "sys", text: "That party is full." }));
            return;
          }
          const member = { id, charId: char.id, name: char.name, user: account.username, place: room.get(id)?.place || currentRegion, ws };
          pty.members.push(member);
          broadcastPartyState(pty);
          syncPartyHost(pty, { room, reason: "party-join" });
          return;
        }
        if (message.op === "invite") {
          const targetId = String(message.to ?? "");
          const target = findSocialTarget(room, message.to, message.user);
          if (!target || target.ws.readyState !== WebSocket.OPEN || target.id === id || hasBlockedUser(target.char?.user, account.username)) {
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
                  { id, charId: char.id, name: char.name, user: account.username, place: room.get(id)?.place || currentRegion, ws },
                ],
              };
              activeParties.set(partyId, pty);
            } else {
              if (!pty.members.some(m => m.id === id)) {
                const member = { id, charId: char.id, name: char.name, user: account.username, place: room.get(id)?.place || currentRegion, ws };
                pty.members.push(member);
                broadcastPartyState(pty);
                syncPartyHost(pty, { room, reason: "party-answer" });
                return;
              }
            }
            broadcastPartyState(pty);
            syncPartyHost(pty, { room, reason: "party-answer" });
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
            const wasLeader = pty.leader === id;
            pty.members = pty.members.filter(m => m.id !== id);
            ws.send(JSON.stringify({ t: "party", op: "state", leader: null, members: [] }));
            if (pty.members.length === 0) {
              activeParties.delete(pty.id);
              syncPartyHost(null, { room, reason: "party-leave", oldLeaderLeft: wasLeader, removedIds: [id] });
            } else {
              if (wasLeader) pty.leader = pty.members[0].id;
              broadcastPartyState(pty);
              syncPartyHost(pty, {
                room,
                reason: "party-leave",
                oldLeaderLeft: wasLeader,
                oldLeaderId: wasLeader ? id : null,
                removedIds: [id],
              });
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
              syncPartyHost(pty, { room, reason: "party-kick", removedIds: [target.id] });
            }
          }
          return;
        }
      }
      if (type === "invite") {
        const target = findSocialTarget(room, message.to, message.user);
        const kind = message.kind === "battle" ? "battle" : "trade";
        if (!target || target.ws.readyState !== WebSocket.OPEN || target.id === id || hasBlockedUser(target.char?.user, account.username)) {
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
            if (hasBlockedUser(target.char?.user, account.username)) {
              ws.send(JSON.stringify({ t: "sys", text: "This player does not accept requests from you." }));
            } else {
              target.ws.send(JSON.stringify({ t: "duel", op: message.op, from: id, to: target.id }));
            }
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
        handleHomeMessage(ctx, message, findSocialTarget);
        return;
      }
}

export function handleSocial(ctx, message) {
  const type = message.t;
  if (!(type === "friends" || type === "duel" || type === "party" || type === "invite" || type === "answer" || type === "trade" || type === "sbase" || type === "home")) return false;
  processSocial(ctx, message);
  return true;
}
