import crypto from "node:crypto";
import { WebSocket } from "ws";
import { roomPiles, playerMarks, regionMarks, worldEdits, worldEvents, matchmakingQueue, charFactions, saves, daycareState, reports, safetyRules, activeParties, saveMap, characters, rooms, letters, users, guilds, harvestDrives, tourneys } from "../state.js";
import { getRegionMarks, getPlayerInitialMarks } from "../dig.js";
import { isStaff } from "../utils.js";
import { broadcastToRoom, findActiveParty, broadcastPartyState } from "../rooms.js";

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

          const pile = {
            id: pileId,
            from: char.name,
            by: char.id,
            byName: char.name,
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

          const pilesPayload = JSON.stringify({
            t: "piles",
            place: currentRegion,
            list: regionPiles,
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
            ws.send(JSON.stringify({ t: "refused", why: "loot already taken", text: "That loot has already been taken." }));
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

          const pilesPayload = JSON.stringify({
            t: "piles",
            place: currentRegion,
            list: regionPiles,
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
        } else if (type === "marks" && Array.isArray(message.f)) {
          for (const item of message.f) {
            const flag = typeof item === "string" ? item : (Array.isArray(item) ? item[0] : item?.f);
            const ms = typeof item === "object" && !Array.isArray(item) ? (item?.ms || 0) : (Array.isArray(item) ? (item[1] || 0) : 0);
            if (flag) {
              markSet.add(flag);
              regMap.set(flag, { ms, expireAt: ms > 0 ? Date.now() + ms : 0 });
              addTuples.push([flag, ms]);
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
        const liftPayload = JSON.stringify({ t: "lift", id, car: message.car, stop: message.stop, from: message.from, t0: Date.now() });
        for (const [otherId, other] of room) {
          if (otherId !== id && other.ws.readyState === WebSocket.OPEN) other.ws.send(liftPayload);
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

      if (type === "edit" || type === "art" || type === "turf") {
        const regionKey = message.region || currentRegion;
        const currentEdits = worldEdits.get(regionKey) ?? [];
        const nextEdits = [...currentEdits, { type, by: char.name, at: Date.now(), data: message }];
        worldEdits.set(regionKey, nextEdits);
        saveMap("world-edits", worldEdits);
        for (const [otherId, other] of room) {
          if (otherId !== id && other.ws.readyState === WebSocket.OPEN) {
            other.ws.send(JSON.stringify({ t: type, id, ...message, by: char.name, at: Date.now() }));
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
      if (type === "fc" || type === "ct" || type === "gym") {
        for (const [otherId, other] of room) {
          if (otherId !== id && other.ws.readyState === WebSocket.OPEN) {
            other.ws.send(JSON.stringify({ t: type, id, from: id, ...message }));
          }
        }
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
          for (const frame of message.c) {
            if (Array.isArray(frame) && typeof frame[0] === "number" && frame[0] > maxSeq) {
              maxSeq = frame[0];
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
        if (player) {
          if (message.look) player.look = message.look;
          if (message.party) player.party = message.party;
        }
        for (const [otherId, other] of room) {
          if (otherId !== id && other.ws.readyState === WebSocket.OPEN) {
            other.ws.send(JSON.stringify({ t: "info", id, ...message }));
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
        if (message.op === "walk") {
          const charCare = daycareState.get(charId) || { steps: 0 };
          charCare.steps = (charCare.steps || 0) + (Number(message.n) || 1);
          daycareState.set(charId, charCare);
          saveMap("daycare-state", daycareState);
          ws.send(JSON.stringify({ t: "care", op: "walk", n: charCare.steps, ok: true }));
          return;
        }
        ws.send(JSON.stringify({ t: "care", ok: true, op: message.op || "answer", n: message.n ?? 0 }));
        return;
      }

      if (type === "table") {
        const roundId = message.round || Math.floor(Date.now() / 10000);
        if (message.op === "spin" || message.op === "bet") {
          const seed = Math.floor(Math.random() * 1000000);
          const landed = Math.floor(Math.random() * 37);
          const stake = Number(message.stake || 10);
          const settleId = "st_table_" + crypto.randomBytes(6).toString("hex");
          ws.send(JSON.stringify({
            t: "settled",
            id: settleId,
            why: "roulette",
            delta: { items: { coins: stake } },
            rev: Date.now(),
            quiet: true,
          }));
          const spunPkt = JSON.stringify({
            t: "table",
            op: "spun",
            round: roundId,
            seed,
            at: landed,
            wins: [{ name: char.name, me: true, net: stake * 2 }],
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
                wins: [{ name: char.name, me: false, net: stake * 2 }],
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
        ws.send(JSON.stringify({ t: "fire", ok: true, id, ...message }));
        for (const [otherId, other] of room) {
          if (otherId !== id && other.ws.readyState === WebSocket.OPEN) {
            other.ws.send(JSON.stringify({ t: "fire", id, ...message }));
          }
        }
        return;
      }

      if (type === "snack") {
        ws.send(JSON.stringify({ t: "snack", ok: true, id, ...message }));
        for (const [otherId, other] of room) {
          if (otherId !== id && other.ws.readyState === WebSocket.OPEN) {
            other.ws.send(JSON.stringify({ t: "snack", id, ...message }));
          }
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
        const charFaction = charFactions.get(charId) || { faction: "league", standing: 100, codename: "" };
        if (message.faction) charFaction.faction = String(message.faction);
        if (message.standing !== undefined) charFaction.standing = Number(message.standing);
        charFactions.set(charId, charFaction);
        saveMap("char-factions", charFactions);
        ws.send(JSON.stringify({ t: "faction", op: "standing", faction: charFaction.faction, standing: charFaction.standing, ...message }));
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
        if (message.op === "kits") {
          ws.send(JSON.stringify({ t: "mask", op: "kits", list: [], worn: null, at: 0 }));
          return;
        }
        if (message.op === "make") {
          const kit = {
            id: crypto.randomBytes(6).toString("hex"),
            alias: message.alias || "Agent",
            look: message.look || {},
            by: message.counter || "salon",
            burnt: false,
          };
          ws.send(JSON.stringify({ t: "mask", op: "made", kit }));
          return;
        }
        ws.send(JSON.stringify({ t: "mask", op: "change", ms: 0, worn: message.worn ?? null, ...message }));
        return;
      }

      if (type === "work") {
        ws.send(JSON.stringify({ t: "work", ok: true, op: message.op || "list", jobs: [], ...message }));
        return;
      }

      if (type === "snag") {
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
        ws.send(JSON.stringify({
          t: "bet",
          ok: true,
          on: message.on,
          side: message.side,
          stake: message.stake || 100,
          pays: (message.stake || 100) * 2,
        }));
        return;
      }

      if (type === "collector") {
        ws.send(JSON.stringify({ t: "collector", ok: true, ...message }));
        return;
      }

      if (type === "w") {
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
        const targetChar = String(message.id || "");
        const target = [...characters.values()].find(c => c.id === targetChar || c.name === targetChar);
        ws.send(JSON.stringify({ t: "peek", id: message.id, ok: true, char: target || null }));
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
        if (player) {
          player.place = newPlace;
          if (message.a) player.lastA = message.a;
        }
        const pty = findActiveParty(id);
        if (pty) {
          const mem = pty.members.find(m => m.id === id);
          if (mem) mem.place = newPlace;
          broadcastPartyState(pty);
        }
        for (const [otherId, other] of room) {
          if (otherId !== id && other.char && other.ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ t: "met", user: other.char.user, name: other.char.name, again: true }));
            other.ws.send(JSON.stringify({ t: "met", user: account.username, name: char.name, again: true }));
          }
        }
        for (const [otherId, other] of room) {
          if (otherId !== id && other.ws.readyState === WebSocket.OPEN) {
            other.ws.send(JSON.stringify({ t: "place", id, place: newPlace, a: message.a, site: message.site }));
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

      if (type === "claim") {
        const userLetters = letters.get(account.username) ?? letters.get(charId) ?? [];
        const unreadCount = userLetters.filter(l => !l.read).length;
        if (unreadCount > 0) {
          ws.send(JSON.stringify({ t: "mail", n: unreadCount, char: charId }));
          for (const letMsg of userLetters) {
            ws.send(JSON.stringify({ t: "letter", ...letMsg }));
          }
        }
        ws.send(JSON.stringify({ t: "settled", id: charId, why: "claim", delta: 0, rev: Number(message.rev) || 1, quiet: true }));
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

      if (type === "boss") {
        const relay = JSON.stringify({ t: "boss", from: id, ...message });
        for (const [otherId, other] of room) {
          if (otherId !== id && other.ws.readyState === WebSocket.OPEN) {
            other.ws.send(relay);
          }
        }
        ws.send(JSON.stringify({ t: "boss", ok: true, ...message }));
        return;
      }

      if (type === "raid") {
        const relay = JSON.stringify({ t: "raid", from: id, ...message });
        for (const [otherId, other] of room) {
          if (otherId !== id && other.ws.readyState === WebSocket.OPEN) {
            other.ws.send(relay);
          }
        }
        ws.send(JSON.stringify({ t: "raid", ok: true, active: true, ...message }));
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
        const tid = String(message.id ?? "");
        const t = tourneys.get(tid);
        if (!t || (t.state && t.state !== "open")) {
          ws.send(JSON.stringify({ t: "tourney", op: "no", text: "Tournament is not open." }));
          return;
        }
        t.entries = Array.isArray(t.entries) ? t.entries : [];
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
        ws.send(JSON.stringify({ t: "staff", ok: true, ...message }));
        return;
      }
}

export function handleGameplay(ctx, message) {
  const type = message.t;
  if (!(type === "loot" || type === "mark" || type === "marks" || type === "door" || type === "lift" || type === "seat" || type === "edit" || type === "art" || type === "turf" || type === "heed" || type === "pvp" || type === "aggr" || type === "fc" || type === "ct" || type === "gym" || type === "call" || type === "wev" || type === "roamers" || type === "herds" || type === "baits" || type === "tw" || type === "fa" || type === "info" || type === "duty" || type === "care" || type === "table" || type === "fire" || type === "snack" || type === "cook" || type === "faction" || type === "codename" || type === "mask" || type === "work" || type === "snag" || type === "bet" || type === "collector" || type === "w" || type === "hallwant" || type === "nf" || type === "peek" || type === "aboard" || type === "road" || type === "exhibit" || type === "place" || type === "active" || type === "claim" || type === "pf" || type === "safety" || type === "fr" || type === "reload" || type === "boss" || type === "raid" || type === "toggles" || type === "country" || type === "flair" || type === "gemblem" || type === "harvest" || type === "tourney" || type === "staff")) return false;
  processGameplay(ctx, message);
  return true;
}
