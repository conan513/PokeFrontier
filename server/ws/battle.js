import crypto from "node:crypto";
import { roomKeyFor, findActiveParty } from "../rooms.js";
import { WebSocket } from "ws";
import { saves, daycareState, battles, activeNpcLocks, charQuests, battleMoves, saveMap, characters, quests } from "../state.js";
import { formatQuestList, formatQuestUnlocks } from "../state.js";
import { grantQuestReward } from "./quest-rewards.js";

function processBattle(ctx, message) {

  const type = message.t;
  if (!["pc", "errand", "wild", "quest", "npc"].includes(type)) return false;

  const { ws, char, account, id, charId, channel, eventId } = ctx;
  const room = ctx.room;
  const currentRegion = ctx.currentRegion;

      if (type === "pc" || type === "errand") {
        ws.send(JSON.stringify({
          t: type,
          ok: true,
          op: message.op,
          ...(type === "errand" && message.op ? { of: message.op } : {}),
          ...(message.quest !== undefined ? { quest: message.quest } : {}),
          ...(message.step !== undefined ? { step: message.step } : {}),
          rev: Date.now(),
          ...(message.box !== undefined ? { box: message.box } : {}),
          ...(message.slot !== undefined ? { slot: message.slot } : {}),
        }));
        return;
      }


      if (type === "wild") {
        const party = findActiveParty(id);
        if (!party) return;
        if (!party.wilds) party.wilds = new Map();
        const sendPartyWild = (payload, excludeId = null) => {
          const packet = JSON.stringify(payload);
          for (const member of party.members) {
            if (member.id === excludeId) continue;
            if (member.place && party.wildsRegion && member.place !== party.wildsRegion) continue;
            if (member.ws.readyState === WebSocket.OPEN) member.ws.send(packet);
          }
        };
        const ownsWild = (wire) => wire.by === id || (!wire.by && party.leader === id);

        if (message.op === "pull") {
          if (party.wilds?.size && (!party.wildsRegion || party.wildsRegion === currentRegion)) {
            ws.send(JSON.stringify({ t: "wilds", list: [...party.wilds.values()] }));
          }
          return;
        }

        if (message.op === "sync") {
          if (party.leader !== id || !Array.isArray(message.list)) return;
          const wilds = new Map();
          for (const entry of message.list.slice(0, 256)) {
            const national = Number(entry?.national);
            const x = Number(entry?.x);
            const z = Number(entry?.z);
            const wildId = String(entry?.id ?? "");
            if (!wildId || wildId.length > 128 || !Number.isInteger(national) || national < 1 || national > 65535 || !Number.isFinite(x) || !Number.isFinite(z)) continue;
            wilds.set(wildId, { ...entry, id: wildId, national, x, z, grades: Array.isArray(entry.grades) ? entry.grades : [0, 0, 0, 0, 0, 0] });
          }
          const previousWilds = party.wilds;
          party.wilds = wilds;
          for (const [wildId, wire] of wilds) {
            if (previousWilds.get(wildId)?.by) wire.by = previousWilds.get(wildId).by;
          }
          party.nativeWildIds = new Set(wilds.keys());
          party.wildsRegion = currentRegion;
          sendPartyWild({ t: "wilds", list: [...wilds.values()] }, id);
          return;
        }

        if (message.op === "positions") {
          if (party.leader !== id || !Array.isArray(message.list)) return;
          const present = new Set();
          const positions = [];
          for (const entry of message.list.slice(0, 512)) {
            if (!Array.isArray(entry) || entry.length < 4) continue;
            const wildId = String(entry[0] ?? "");
            if (!party.nativeWildIds?.has(wildId)) continue;
            const wire = party.wilds.get(wildId);
            if (!wire) continue;
            const [x, z, facing, anim] = entry.slice(1, 5).map(Number);
            if (![x, z, facing, anim].every(Number.isFinite)) continue;
            present.add(wildId);
            if (wire.by && wire.by !== id) continue;
            wire.x = x;
            wire.z = z;
            wire.facing = facing;
            wire.anim = anim;
            if (Number.isFinite(Number(entry[8]))) wire.hp = Math.max(0, Math.min(1, Number(entry[8])));
            if (wire.hp <= 0) {
              party.nativeWildIds.delete(wildId);
              party.wilds.delete(wildId);
              sendPartyWild({ t: "wd", out: [wildId] });
              continue;
            }
            positions.push([wildId, x, z, facing, anim, wire.by ?? "", wire.air ?? 0, wire.sh ?? 0, wire.hp ?? 1, wire.lk ?? 0, Number.isFinite(Number(entry[10])) ? Number(entry[10]) : undefined]);
          }
          const removed = [];
          for (const wildId of party.nativeWildIds ?? []) {
            if (!present.has(wildId)) {
              party.nativeWildIds.delete(wildId);
              party.wilds.delete(wildId);
              removed.push(wildId);
            }
          }
          if (positions.length) sendPartyWild({ t: "wd", s: positions }, id);
          if (removed.length) sendPartyWild({ t: "wd", out: removed }, id);
          return;
        }

        if (message.op === "call") {
          if (party.leader !== id) return;
          if (party.wildsRegion !== currentRegion) {
            party.wilds.clear();
            party.wildsRegion = currentRegion;
          }
          const national = Number(message.national);
          const x = Number(message.x);
          const z = Number(message.z);
          if (!Number.isInteger(national) || national < 1 || national > 65535 || !Number.isFinite(x) || !Number.isFinite(z)) return;
          const wildId = "w_" + crypto.randomBytes(8).toString("hex");
          const wire = { id: wildId, national, x, z, facing: 0, anim: 0, hp: 1 };
          party.wilds.set(wildId, wire);
          sendPartyWild({ t: "wd", add: [wire] });
          return;
        }

        if (message.op === "claim") {
          const wire = party.wilds.get(String(message.id ?? ""));
          if (!wire) return;
          if (wire.by && wire.by !== id) {
            ws.send(JSON.stringify({ t: "wd", add: [wire] }));
            ws.send(JSON.stringify({ t: "wild", op: "busy", id: wire.id, by: wire.by }));
            return;
          }
          wire.by = id;
          sendPartyWild({ t: "wd", add: [wire] });
          ws.send(JSON.stringify({ t: "wild", op: "claimed", id: wire.id, hp: wire.hp ?? 1 }));
          return;
        }

        if (message.op === "pos") {
          const wire = party.wilds.get(String(message.id ?? ""));
          if (!wire) return;
          if (!ownsWild(wire)) {
            ws.send(JSON.stringify({ t: "wd", add: [wire] }));
            return;
          }
          for (const key of ["x", "z"]) {
            const value = Number(message[key]);
            if (Number.isFinite(value)) wire[key] = value;
          }
          for (const [key, source] of [["air", "y"], ["sh", "sh"], ["lk", "lk"], ["hp", "hp"]]) {
            const value = Number(message[source]);
            if (Number.isFinite(value)) wire[key] = value;
          }
          if (wire.hp <= 0) {
            party.nativeWildIds?.delete(wire.id);
            party.wilds.delete(wire.id);
            sendPartyWild({ t: "wd", out: [wire.id] });
            return;
          }
          const facing = Number(message.facing ?? message.f);
          if (Number.isFinite(facing)) wire.facing = facing;
          sendPartyWild({
            t: "wd",
            s: [[wire.id, wire.x, wire.z, wire.facing ?? 0, wire.anim ?? 0, wire.by ?? "", wire.air ?? 0, wire.sh ?? 0, wire.hp ?? 1, wire.lk ?? 0]],
          });
          return;
        }

        if (message.op === "swing") {
          const wire = party.wilds.get(String(message.id ?? ""));
          if (!wire || !ownsWild(wire)) return;
          const facing = Number(message.f ?? message.facing);
          if (Number.isFinite(facing)) wire.facing = facing;
          sendPartyWild({
            t: "wd",
            sw: [[message.id, message.move, message.x ?? wire.x ?? 0, message.z ?? wire.z ?? 0, facing ?? wire.facing ?? 0, message.aim ?? 0]],
          });
          sendPartyWild({
            t: "wd",
            s: [[wire.id, wire.x, wire.z, wire.facing ?? 0, wire.anim ?? 0, wire.by ?? "", wire.air ?? 0, wire.sh ?? 0, wire.hp ?? 1, wire.lk ?? 0]],
          });
          return;
        }

        if (message.op === "hit") {
          const wire = party.wilds.get(String(message.id ?? ""));
          if (!wire || !ownsWild(wire)) return;
          const move = Number(message.move ?? message.m);
          const x = Number.isFinite(Number(message.x)) ? Number(message.x) : wire.x;
          const z = Number.isFinite(Number(message.z)) ? Number(message.z) : wire.z;
          const dx = Number.isFinite(Number(message.dx ?? message.d?.[0])) ? Number(message.dx ?? message.d?.[0]) : 0;
          const dz = Number.isFinite(Number(message.dz ?? message.d?.[1])) ? Number(message.dz ?? message.d?.[1]) : 0;
          const hp = Number(message.hp);
          if (Number.isFinite(hp)) wire.hp = Math.max(0, Math.min(1, hp));
          sendPartyWild({
            t: "wd",
            hit: [[wire.id, Number.isFinite(move) ? move : 0, x, z, dx, dz, wire.hp ?? 1]],
          });
          if (wire.hp <= 0) {
            party.nativeWildIds?.delete(wire.id);
            party.wilds.delete(wire.id);
            sendPartyWild({ t: "wd", out: [wire.id] });
          }
          return;
        }

        if (message.op === "ball") {
          const wire = party.wilds.get(String(message.id ?? ""));
          if (wire && ownsWild(wire)) sendPartyWild({ t: "wild", op: "ball", id: message.id });
          return;
        }

        if (message.op === "ballout") {
          const wire = party.wilds.get(String(message.id ?? ""));
          if (wire) sendPartyWild({ t: "wild", op: "ballout", id: wire.id }, id);
          return;
        }

        if (message.op === "end") {
          const wildId = String(message.id ?? "");
          const wire = party.wilds.get(wildId);
          if (!wire || !ownsWild(wire)) return;
          if (message.why === "released") {
            if (wire.by === id) delete wire.by;
            sendPartyWild({ t: "wd", add: [wire] });
            return;
          }
          party.wilds.delete(wildId);
          sendPartyWild({ t: "wd", out: [wildId] });
          return;
        }
      }

      if (message.kind === "line" || ["hooked", "bite", "bob"].includes(type)) {
        const linePkt = JSON.stringify({ ...message, id, from: id, t: message.t || "line" });
        for (const [otherId, other] of room) {
          if (otherId !== id && other.ws.readyState === WebSocket.OPEN) {
            other.ws.send(linePkt);
          }
        }
        return;
      }


      if (type === "quest") {
        const charQuestState = charQuests.get(charId) || { list: [], qp: 0, unlocks: [], wornTitle: null };
        const op = message.op;
        if (op === "wear") {
          charQuestState.wornTitle = message.title || null;
          charQuests.set(charId, charQuestState);
          saveMap("char-quests", charQuests);
          ws.send(JSON.stringify({ t: "quest", op: "worn", title: charQuestState.wornTitle }));
          const player = room.get(id);
          const rosterUpdate = JSON.stringify({
            t: "roster",
            add: [{
              id,
              char: charId,
              name: char?.name,
              user: account.username,
              place: player?.place ?? currentRegion,
              look: player?.look ?? player?.state?.look ?? char?.look ?? null,
              party: player?.party ?? player?.state?.party ?? null,
              ti: charQuestState.wornTitle,
            }],
          });
          for (const [otherId, other] of room) {
            if (otherId !== id && other.ws.readyState === WebSocket.OPEN) other.ws.send(rosterUpdate);
          }
          return;
        }
        if (op === "step") {
          const q = String(message.quest || "");
          const stage = String(message.stage || "step_1");
          if (!q || q.length > 120 || stage.length > 120) return;
          let entry = charQuestState.list.find(x => x.quest === q);
          if (!entry) {
            entry = { quest: q, stage, done: [], credited: [] };
            charQuestState.list.push(entry);
          }
          entry.done = Array.isArray(entry.done) ? entry.done : [];
          entry.credited = Array.isArray(entry.credited) ? entry.credited : [];
          const part = typeof message.part === "string" && message.part.length <= 120 ? message.part : "";
          const creditKey = `${stage}:${part}`;
          const newlyCredited = !entry.credited.includes(creditKey);
          if (part && !entry.done.includes(part)) entry.done.push(part);
          entry.stage = stage;
          if (newlyCredited) {
            entry.credited.push(creditKey);
            charQuestState.qp = (charQuestState.qp || 0) + 10;
          }
          charQuests.set(charId, charQuestState);
          saveMap("char-quests", charQuests);
          ws.send(JSON.stringify(newlyCredited
            ? { t: "quest", op: "credit", quest: q, stage, unlocks: [] }
            : {
              t: "quest",
              op: "state",
              list: formatQuestList(charQuestState.list),
              qp: charQuestState.qp || 0,
              unlocks: formatQuestUnlocks(charQuestState.unlocks || []),
            }));
          return;
        }
        if (op === "gather") {
          const gKey = `${message.quest || "epic"}_${message.stage || "1"}`;
          ws.send(JSON.stringify({ t: "quest", op: "gather", g: gKey, who: [char.name] }));
          for (const [, other] of room) {
            if (other.ws.readyState === WebSocket.OPEN) {
              other.ws.send(JSON.stringify({ t: "quest", op: "up", place: currentRegion, list: [gKey] }));
            }
          }
          return;
        }
        if (op === "state") {
          ws.send(JSON.stringify({
            t: "quest",
            op: "state",
            list: formatQuestList(charQuestState.list || []),
            qp: charQuestState.qp || 0,
            unlocks: formatQuestUnlocks(charQuestState.unlocks || []),
          }));
          return;
        }
        ws.send(JSON.stringify({ t: "quest", ok: true, ...message }));
        return;
      }

      if (type === "npc") {
        const targetNpc = String(message.id || message.npc || message.k || "").toLowerCase();
        const questKey = String(message.quest || "");
        const op = String(message.op || "");
        
        // Milestone Story Progression: Prof. Oak (visit-oak)
        if (targetNpc === "oak" || targetNpc === "desk:oak" || questKey === "visit-oak") {
          const charQuestState = charQuests.get(charId) || { list: [], qp: 0, unlocks: [], wornTitle: null };
          charQuestState.list = Array.isArray(charQuestState.list) ? charQuestState.list : [];
          charQuestState.unlocks = Array.isArray(charQuestState.unlocks) ? charQuestState.unlocks : [];
          let entry = charQuestState.list.find(x => x.quest === "visit-oak");
          const firstCompletion = entry?.stage !== "done";
          if (!entry) {
            entry = { quest: "visit-oak", stage: "done", done: ["dex", "starter-balls"] };
            charQuestState.list.push(entry);
          } else {
            entry.stage = "done";
          }
          if (!charQuestState.unlocks.includes("title.pokedex_bearer")) {
            charQuestState.unlocks.push("title.pokedex_bearer");
          }
          if (firstCompletion) charQuestState.qp = (charQuestState.qp || 0) + 50;
          charQuests.set(charId, charQuestState);
          saveMap("char-quests", charQuests);

          char.hasDex = true;
          characters.set(charId, char);
          saveMap("characters", characters);

          const oakPages = [
            "Prof. Oak: Ah, welcome! You must be new to Pallet Town.",
            "Prof. Oak: Here is your Pokédex! It automatically records data on Pokémon you've seen or caught.",
            "Prof. Oak: Take these Pokéballs as well. Throw them at weakened wild Pokémon to catch them!",
            "Prof. Oak: A grand adventure awaits you. Head north along Route 1 toward Viridian City!"
          ];

          ws.send(JSON.stringify({
            t: "npc",
            ok: true,
            id: "oak",
            quest: "visit-oak",
            done: true,
            ...(firstCompletion ? { reward: { dex: true, balls: 10, items: { pokeBall: 10, potion: 5, antidote: 3, repel: 2 } } } : {}),
            pages: oakPages,
          }));
          ws.send(JSON.stringify({
            t: "quest",
            op: "credit",
            quest: "visit-oak",
            stage: "done",
            unlocks: formatQuestUnlocks(["dex", "starter-balls", "title.pokedex_bearer"]),
          }));
          if (firstCompletion) grantQuestReward(ctx, "visit-oak");
          return;
        }

        // Milestone Story Progression: Prof. Elm (visit-elm)
        if (targetNpc === "elm" || targetNpc === "desk:elm" || questKey === "visit-elm") {
          const charQuestState = charQuests.get(charId) || { list: [], qp: 0, unlocks: [], wornTitle: null };
          charQuestState.list = Array.isArray(charQuestState.list) ? charQuestState.list : [];
          charQuestState.unlocks = Array.isArray(charQuestState.unlocks) ? charQuestState.unlocks : [];
          let entry = charQuestState.list.find(x => x.quest === "visit-elm");
          const firstCompletion = entry?.stage !== "done";
          if (!entry) {
            entry = { quest: "visit-elm", stage: "done", done: ["dex", "starter-balls"] };
            charQuestState.list.push(entry);
          } else {
            entry.stage = "done";
          }
          if (!charQuestState.unlocks.includes("title.egg_researcher")) {
            charQuestState.unlocks.push("title.egg_researcher");
          }
          if (firstCompletion) charQuestState.qp = (charQuestState.qp || 0) + 50;
          charQuests.set(charId, charQuestState);
          saveMap("char-quests", charQuests);

          char.hasDex = true;
          characters.set(charId, char);
          saveMap("characters", characters);

          const elmPages = [
            "Prof. Elm: Hello there! Welcome to my laboratory in New Bark Town.",
            "Prof. Elm: I study Pokémon evolution and breeding. Here is your Pokédex to help my research!",
            "Prof. Elm: And here are some Pokéballs. Always treat your Pokémon with love and care!"
          ];

          ws.send(JSON.stringify({
            t: "npc",
            ok: true,
            id: "elm",
            quest: "visit-elm",
            done: true,
            ...(firstCompletion ? { reward: { dex: true, balls: 10, items: { pokeBall: 10, potion: 5, antidote: 3, repel: 2 } } } : {}),
            pages: elmPages,
          }));
          ws.send(JSON.stringify({
            t: "quest",
            op: "credit",
            quest: "visit-elm",
            stage: "done",
            unlocks: formatQuestUnlocks(["dex", "starter-balls", "title.egg_researcher"]),
          }));
          if (firstCompletion) grantQuestReward(ctx, "visit-elm");
          return;
        }

        // Scripted NPC / Trainer Battle & Dialogue locking state machine
        if (op === "lock") {
          const npcKey = String(message.k || message.id || "");
          const isTalk = !!message.talk;
          const existing = activeNpcLocks.get(npcKey);

          if (existing && existing.id !== id && !isTalk && !existing.talk) {
            // NPC is already locked in battle by another player
            ws.send(JSON.stringify({
              t: "npc",
              op: "busy",
              k: npcKey,
              id: existing.id,
              name: existing.name,
            }));
            return;
          }

          // Lock acquired
          activeNpcLocks.set(npcKey, {
            charId,
            id,
            name: char?.name || charId,
            talk: isTalk,
            at: Date.now(),
            roomKey: roomKeyFor(currentRegion, channel, eventId),
          });

          // Reply 'ok' to the requester so dialogue or battle commences immediately!
          ws.send(JSON.stringify({
            t: "npc",
            op: "ok",
            k: npcKey,
          }));

          // Broadcast 'on' to other players in the room
          for (const [otherId, other] of room) {
            if (otherId !== id && other.ws.readyState === WebSocket.OPEN) {
              other.ws.send(JSON.stringify({
                t: "npc",
                op: "on",
                k: npcKey,
                id,
                name: char?.name || charId,
                talk: isTalk ? 1 : 0,
              }));
            }
          }
          return;
        }

        if (op === "free") {
          const npcKey = String(message.k || message.id || "");
          const existing = activeNpcLocks.get(npcKey);
          if (existing && existing.id === id) {
            activeNpcLocks.delete(npcKey);
          }
          const isTalk = !!message.talk;
          const result = String(message.r || "quit");

          // Broadcast 'off' to other players in the room
          for (const [otherId, other] of room) {
            if (otherId !== id && other.ws.readyState === WebSocket.OPEN) {
              other.ws.send(JSON.stringify({
                t: "npc",
                op: "off",
                k: npcKey,
                id,
                name: char?.name || charId,
                r: result,
                talk: isTalk ? 1 : 0,
              }));
            }
          }

          ws.send(JSON.stringify({
            t: "npc",
            op: "free",
            ok: true,
            k: npcKey,
          }));
          return;
        }

        if (op === "say") {
          const npcKey = String(message.k || message.id || "");
          for (const [otherId, other] of room) {
            if (otherId !== id && other.ws.readyState === WebSocket.OPEN) {
              other.ws.send(JSON.stringify({
                t: "npc",
                op: "say",
                k: npcKey,
                text: String(message.text || ""),
                id,
              }));
            }
          }
          return;
        }

        if (op === "feel") {
          const npcKey = String(message.k || message.id || "");
          for (const [otherId, other] of room) {
            if (otherId !== id && other.ws.readyState === WebSocket.OPEN) {
              other.ws.send(JSON.stringify({
                t: "npc",
                op: "feel",
                k: npcKey,
                e: message.e,
                id,
              }));
            }
          }
          return;
        }

        ws.send(JSON.stringify({ t: "npc", ok: true, ...message }));
        return;
      }
}

export function handleBattle(ctx, message) {
  const type = message.t;
  if (!(type === "pc" || type === "errand" || type === "wild" || type === "quest" || type === "npc")) return false;
  processBattle(ctx, message);
  return true;
}
