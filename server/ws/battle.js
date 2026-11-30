import { roomKeyFor } from "../rooms.js";
import { WebSocket } from "ws";
import { saves, daycareState, battles, activeNpcLocks, charQuests, battleMoves, saveMap, characters, quests } from "../state.js";
import { formatQuestList, formatQuestUnlocks } from "../state.js";
import { grantQuestReward } from "./quest-rewards.js";

function processBattle(ctx, message) {

  const type = message.t;
  if (!["pc", "errand", "quest", "npc"].includes(type)) return false;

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
        if (op === "drop") {
          const q = String(message.quest || "");
          if (!q || q.length > 120) return;
          charQuestState.list = Array.isArray(charQuestState.list) ? charQuestState.list : [];
          const remaining = charQuestState.list.filter(entry => entry?.quest !== q);
          if (remaining.length !== charQuestState.list.length) {
            charQuestState.list = remaining;
            charQuests.set(charId, charQuestState);
            saveMap("char-quests", charQuests);
          }
          ws.send(JSON.stringify({
            t: "quest",
            op: "state",
            list: formatQuestList(charQuestState.list),
            qp: charQuestState.qp || 0,
            unlocks: formatQuestUnlocks(charQuestState.unlocks || []),
          }));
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
        if (op === "take") {
          const q = String(message.quest || "");
          const stage = String(message.stage || "step_1");
          if (!q || q.length > 120 || stage.length > 120) return;
          let entry = charQuestState.list.find(x => x.quest === q);
          if (!entry) {
            entry = {
              quest: q,
              stage,
              chose: {},
              parts: [],
              done: [],
              credited: [],
              level: 0,
            };
            charQuestState.list.push(entry);
          }
          if (entry.stage === "step_1" && stage !== "step_1") entry.stage = stage;
          charQuestState.qp = charQuestState.qp || 0;
          charQuests.set(charId, charQuestState);
          saveMap("char-quests", charQuests);
          ws.send(JSON.stringify({
            t: "quest",
            op: "state",
            list: formatQuestList(charQuestState.list || []),
            qp: charQuestState.qp || 0,
            unlocks: formatQuestUnlocks(charQuestState.unlocks || []),
          }));
          return;
        }
        if (op === "choose") {
          const q = String(message.quest || "");
          const stage = String(message.stage || "");
          const pick = String(message.pick || "");
          if (!q || q.length > 120 || stage.length > 120 || pick.length > 120) return;
          let entry = charQuestState.list.find(x => x.quest === q);
          if (!entry) entry = { quest: q, stage, chose: {}, parts: [], done: [], credited: [] };
          entry.chose = entry.chose && typeof entry.chose === "object" ? entry.chose : {};
          entry.chose[stage] = pick;
          entry.stage = stage;
          if (!charQuestState.list.includes(entry)) charQuestState.list.push(entry);
          charQuests.set(charId, charQuestState);
          saveMap("char-quests", charQuests);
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
  if (!(type === "pc" || type === "errand" || type === "quest" || type === "npc")) return false;
  processBattle(ctx, message);
  return true;
}
