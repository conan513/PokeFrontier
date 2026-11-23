import crypto from "node:crypto";
import { roomKeyFor } from "../rooms.js";
import { WebSocket } from "ws";
import { saves, daycareState, battles, activeNpcLocks, charQuests, battleMoves, saveMap, characters, quests } from "../state.js";
import { formatQuestList, formatQuestUnlocks } from "../state.js";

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
          rev: Date.now(),
          ...(message.box !== undefined ? { box: message.box } : {}),
          ...(message.slot !== undefined ? { slot: message.slot } : {}),
        }));
        return;
      }


      if (type === "wild") {
        const sendWild = (payload, recipients = room) => {
          const packet = JSON.stringify(payload);
          for (const [targetId, target] of recipients) {
            if (target.ws.readyState === WebSocket.OPEN) target.ws.send(packet);
          }
        };

        if (message.op === "call") {
          const national = Number(message.national);
          const x = Number(message.x);
          const z = Number(message.z);
          if (room.wilds.size >= 128 || !Number.isInteger(national) || national < 1 || national > 65535 || !Number.isFinite(x) || !Number.isFinite(z)) {
            ws.send(JSON.stringify({ t: "wild", op: "lost", id: "", why: "invalid" }));
            return;
          }
          const wildId = "w_" + crypto.randomBytes(8).toString("hex");
          const wire = { id: wildId, national, x, z, facing: 0, anim: 0 };
          room.wilds.set(wildId, { wire, owner: id, updatedAt: Date.now() });
          sendWild({ t: "wd", add: [wire] });
          return;
        }

        if (message.op === "claim") {
          const wild = room.wilds.get(String(message.id ?? ""));
          if (!wild || (wild.wire.by && wild.wire.by !== id)) {
            ws.send(JSON.stringify({ t: "wild", op: "lost", id: message.id, why: "taken" }));
            return;
          }
          wild.wire = { ...wild.wire, by: id };
          wild.updatedAt = Date.now();
          sendWild({ t: "wd", add: [wild.wire] });
          ws.send(JSON.stringify({ t: "wild", op: "claimed", id: wild.wire.id, hp: wild.wire.hp ?? 1 }));
          for (const [otherId, other] of room) {
            if (otherId !== id && other.ws.readyState === WebSocket.OPEN) {
              other.ws.send(JSON.stringify({ t: "wild", op: "taken", id: wild.wire.id, why: "taken" }));
            }
          }
          return;
        }

        if (message.op === "pos") {
          const wild = room.wilds.get(String(message.id ?? ""));
          if (!wild || wild.wire.by !== id) return;
          for (const key of ["x", "z"]) {
            const value = Number(message[key]);
            if (Number.isFinite(value)) wild.wire[key] = value;
          }
          for (const [key, source] of [["air", "y"], ["sh", "sh"], ["lk", "lk"], ["hp", "hp"]]) {
            const value = Number(message[source]);
            if (Number.isFinite(value)) wild.wire[key] = value;
          }
          wild.updatedAt = Date.now();
          sendWild({
            t: "wd",
            s: [[wild.wire.id, wild.wire.x, wild.wire.z, wild.wire.facing ?? 0, wild.wire.anim ?? 0, id, wild.wire.air ?? 0, wild.wire.sh ?? 0, wild.wire.hp, wild.wire.lk ?? 0]],
          });
          return;
        }

        if (message.op === "end") {
          const wildId = String(message.id ?? "");
          const wild = room.wilds.get(wildId);
          if (!wild || (wild.wire.by ? wild.wire.by !== id : wild.owner !== id)) return;
          room.wilds.delete(wildId);
          sendWild({ t: "wilds", list: [...room.wilds.values()].map((entry) => entry.wire) });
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
          return;
        }
        if (op === "step") {
          const q = String(message.quest || "");
          const stage = String(message.stage || "step_1");
          let entry = charQuestState.list.find(x => x.quest === q);
          if (!entry) {
            entry = { quest: q, stage, done: [] };
            charQuestState.list.push(entry);
          }
          entry.stage = stage;
          if (message.part && !entry.done.includes(message.part)) entry.done.push(message.part);
          charQuestState.qp = (charQuestState.qp || 0) + 10;
          charQuests.set(charId, charQuestState);
          saveMap("char-quests", charQuests);
          ws.send(JSON.stringify({ t: "quest", op: "credit", quest: q, stage, unlocks: [] }));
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
          let entry = charQuestState.list.find(x => x.quest === "visit-oak");
          if (!entry) {
            entry = { quest: "visit-oak", stage: "done", done: ["dex", "starter-balls"] };
            charQuestState.list.push(entry);
          } else {
            entry.stage = "done";
          }
          if (!charQuestState.unlocks.includes("title.pokedex_bearer")) {
            charQuestState.unlocks.push("title.pokedex_bearer");
          }
          charQuestState.qp = (charQuestState.qp || 0) + 50;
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
            reward: { dex: true, balls: 5 },
            pages: oakPages,
          }));
          ws.send(JSON.stringify({
            t: "quest",
            op: "credit",
            quest: "visit-oak",
            stage: "done",
            unlocks: formatQuestUnlocks(["dex", "starter-balls", "title.pokedex_bearer"]),
          }));
          return;
        }

        // Milestone Story Progression: Prof. Elm (visit-elm)
        if (targetNpc === "elm" || targetNpc === "desk:elm" || questKey === "visit-elm") {
          const charQuestState = charQuests.get(charId) || { list: [], qp: 0, unlocks: [], wornTitle: null };
          let entry = charQuestState.list.find(x => x.quest === "visit-elm");
          if (!entry) {
            entry = { quest: "visit-elm", stage: "done", done: ["dex", "starter-balls"] };
            charQuestState.list.push(entry);
          } else {
            entry.stage = "done";
          }
          if (!charQuestState.unlocks.includes("title.egg_researcher")) {
            charQuestState.unlocks.push("title.egg_researcher");
          }
          charQuestState.qp = (charQuestState.qp || 0) + 50;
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
            reward: { dex: true, balls: 5 },
            pages: elmPages,
          }));
          ws.send(JSON.stringify({
            t: "quest",
            op: "credit",
            quest: "visit-elm",
            stage: "done",
            unlocks: formatQuestUnlocks(["dex", "starter-balls", "title.egg_researcher"]),
          }));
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
