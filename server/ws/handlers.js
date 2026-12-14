import { WebSocket } from "ws";
import { quests, npcState, charFactions, guilds, mounts, parties, saveMap } from "../state.js";
import { KNOWN_RELAY_TYPES } from "../config.js";
import { handleBatchedFrames, handleMovement } from "./movement.js";
import { handleChat } from "./chat.js";
import { handleEconomy } from "./economy.js";
import { handleSocial } from "./social.js";
import { handleBattle } from "./battle.js";
import { handleGameplay } from "./gameplay.js";
import { handlePartyHostMessage } from "./party-host.js";

export function updatePersistentState(ctx, message) {
  const type = message.t;
  const { charId, currentRegion: region } = ctx;

      if (["quest", "npc", "errand", "care", "codename", "home", "work", "team-rocket-errand"].includes(type)) {
        const key = charId;
        if (type === "quest") {
          quests.set(key, Array.isArray(message.quests) ? message.quests : (quests.get(key) ?? []));
          saveMap("quests", quests);
        }
        if (["npc", "sbase", "errand", "care", "codename", "home", "work"].includes(type)) {
          npcState.set(key, { ...(npcState.get(key) ?? {}), [type]: message });
          saveMap("npc-state", npcState);
        }
      }
      if (type === "guild") {
        guilds.set(charId, { guild: message.guild ?? null, role: message.role ?? null, updatedAt: Date.now() });
        saveMap("guilds", guilds);
      }
      if (["lift", "ride", "fly", "mount", "seat", "aboard", "tele"].includes(type)) {
        mounts.set(charId, { riding: type === "lift" || type === "ride", flying: type === "fly" || message.fly === true, species: message.species ?? null, place: message.place ?? region, updatedAt: Date.now() });
        saveMap("mounts", mounts);
      }
      if (["party", "party-invite", "party-kick", "invite", "answer"].includes(type)) {
        const key = charId;
        parties.set(key, Array.isArray(message.members) ? message.members : (parties.get(key) ?? []));
        saveMap("parties", parties);
      }


}

export function handleWebSocketMessage(ctx, message) {
  if (Array.isArray(message)) {
    return handleBatchedFrames(ctx, message);
  }

  const { ws, char, account, id } = ctx;
  const room = ctx.room;
  const type = message.t;

  if (type === "wild" && message.op === "seek") {
    ws.send(JSON.stringify({ t: "wild", op: "chain", id: 0, links: [], odds: 0.000244140625 }));
    return;
  }
  if (type === "wild" || type === "wd" || type === "wilds") return;
  if (handlePartyHostMessage(ctx, message)) return;
  if (type === "tr") {
    ws.send(JSON.stringify({ t: "tr", n: message.n, later: true }));
    return;
  }
  if (type === "cross" && message.to) {
    ws.send(JSON.stringify({ t: "hand", to: String(message.to), n: ctx.channel || 1 }));
    return;
  }
  if (type === "arrived" || type === "polish") return;

  if (handleMovement(ctx, message)) return;

  // Persistent state synchronization across feature types
  updatePersistentState(ctx, message);

  if (handleChat(ctx, message)) return;
  if (handleEconomy(ctx, message)) return;
  if (handleSocial(ctx, message)) return;
  if (handleBattle(ctx, message)) return;
  if (handleGameplay(ctx, message)) return;

  // Unknown relay fallback
  if (!KNOWN_RELAY_TYPES.has(type)) {
    console.warn(`[WS UNHANDLED MSG] type='${type}' from ${char?.name || account.username || id}:`, JSON.stringify(message));
  }

  for (const [otherId, other] of room) {
    if (otherId !== id && other.ws.readyState === WebSocket.OPEN) {
      other.ws.send(JSON.stringify({ ...message, id }));
    }
  }
}
