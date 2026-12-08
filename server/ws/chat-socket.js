import { WebSocket } from "ws";
import { decodeWireMessage, createWireMemory } from "./wire.js";
import { characters, mutedUsers, rooms, tokens } from "../state.js";
import { getStaffBadge, getUserRoles } from "../utils.js";

const CHAT_REGIONS = new Set(["am", "eu", "ap"]);
const CHAT_REACTIONS = new Set(["👍", "❤️", "😂", "😮", "😢", "🎉", "🔥", "👏", "🙏", "👀", "💯", "🤔", "😍", "😎", "😅", "😡", "🥳", "✨", "⭐", "💀", "🙌"]);
const MAX_CHAT_HISTORY = 100;
const chatClients = new Set();
const chatHistory = [];
let nextChatLineId = 1;

function isChatChannel(value) {
  return typeof value === "string" && /^[a-z]{2}(?:-[a-z]{2,8})?$/i.test(value);
}

function requestedChannels(values) {
  const channels = new Set(values.filter((value) => CHAT_REGIONS.has(value) || isChatChannel(value)));
  return channels;
}

function send(ws, message) {
  if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(message));
}

function lineFor(client, line) {
  const { region, language, reactors, ...payload } = line;
  return { ...payload, ...(line.user === client.username ? { me: true } : {}) };
}

function chatLogFor(client) {
  return chatHistory
    .filter((line) => line.region === client.region
      && (line.language ? client.channels.has(line.language) : true))
    .map(({ region, language, ...line }) => lineFor(client, line));
}

function broadcast(line) {
  chatHistory.push(line);
  if (chatHistory.length > MAX_CHAT_HISTORY) chatHistory.shift();
  for (const client of chatClients) {
    if (client.region !== line.region) continue;
    if (line.language && !client.channels.has(line.language)) continue;
    send(client.ws, lineFor(client, line));
  }
}

function onlineCharacter(username) {
  for (const room of rooms.values()) {
    for (const player of room.values()) {
      if (player.char?.user?.toLowerCase() === username.toLowerCase()) return player.char;
    }
  }
  return [...characters.values()].find((character) => character.user?.toLowerCase() === username.toLowerCase());
}

function sendChatLine(client, text, language = null, extra = {}) {
  const line = {
    t: "chat",
    id: nextChatLineId++,
    name: client.character?.name || client.username,
    user: client.username,
    text,
    reactors: new Map(),
    ...(language ? { ch: "l", lg: language } : {}),
    ...extra,
    region: client.region,
    ...(language ? { language } : {}),
  };
  broadcast(line);
}

function handleMessage(client, message) {
  if (!message || typeof message !== "object" || Array.isArray(message)) return;
  if (message.t === "langs") {
    if (!Array.isArray(message.on)) return;
    const updated = requestedChannels(message.on.filter((value) => typeof value === "string").slice(0, 20));
    if (![...updated].some((value) => CHAT_REGIONS.has(value))) updated.add(client.region);
    client.channels = updated;
    return;
  }

  if (message.t === "react") {
    if (!Number.isSafeInteger(message.id) || !CHAT_REACTIONS.has(message.e)) return;
    const line = chatHistory.find((entry) => entry.id === message.id);
    if (!line || line.region !== client.region) return;
    line.reactors.set(client.username.toLowerCase(), message.e);
    const counts = {};
    for (const emoji of line.reactors.values()) counts[emoji] = (counts[emoji] ?? 0) + 1;
    for (const client of chatClients) {
      if (client.region !== line.region || (line.language && !client.channels.has(line.language))) continue;
      send(client.ws, {
        t: "reacts",
        id: message.id,
        counts,
        ...(line.reactors.get(client.username.toLowerCase()) ? { mine: line.reactors.get(client.username.toLowerCase()) } : {}),
      });
    }
    return;
  }

  if (message.t !== "say" || typeof message.text !== "string") return;
  const text = message.text.trim();
  if (!text || text.length > 500) return;
  const mutedUntil = mutedUsers.get(client.username.toLowerCase());
  if (mutedUntil && mutedUntil > Date.now()) {
    send(client.ws, { t: "sys", text: `You are currently muted (${Math.ceil((mutedUntil - Date.now()) / 1000)}s remaining).` });
    return;
  }

  const langCommand = text.match(/^\/(?:l|lang)\s+([a-z]{2}(?:-[a-z]{2,8})?)\s+([\s\S]+)$/i);
  if (langCommand) {
    const language = langCommand[1].toLowerCase();
    if (!client.channels.has(language)) {
      send(client.ws, { t: "sys", text: "Subscribe to that language channel before chatting there." });
      return;
    }
    sendChatLine(client, langCommand[2].trim(), language);
    return;
  }

  if (text.startsWith("/")) return;
  if (client.lastMessageAt && Date.now() - client.lastMessageAt < 500) return;
  client.lastMessageAt = Date.now();
  const badge = getStaffBadge(getUserRoles(client.username));
  sendChatLine(client, text, null, badge ? { st: badge } : {});
}

export function handleChatSocket(ws, url, token) {
  const account = tokens.get(token);
  if (!account?.username) {
    ws.close(4005, "SignedOut");
    return;
  }

  const channels = requestedChannels((url.searchParams.get("langs") ?? "").split(","));
  const region = [...channels].find((channel) => CHAT_REGIONS.has(channel)) ?? "am";
  channels.add(region);
  const client = {
    ws,
    username: account.username,
    character: onlineCharacter(account.username),
    region,
    channels,
    lastMessageAt: 0,
    rateWindowAt: Date.now(),
    rateCount: 0,
  };
  const chatWireMemory = createWireMemory();
  chatClients.add(client);
  send(ws, { t: "chatlog", of: "room", lines: chatLogFor(client) });

  ws.on("message", (raw) => {
    const now = Date.now();
    if (now - client.rateWindowAt >= 10000) {
      client.rateWindowAt = now;
      client.rateCount = 0;
    }
    if (++client.rateCount > 60) return;

    const text = raw.toString();
    if (text === "ping") return;
    if (Buffer.byteLength(text) > 8192) return;
    if (text.startsWith("{") || text === "[") {
      try {
        handleMessage(client, JSON.parse(text));
      } catch (error) {
        console.warn(`[CHAT WS] Invalid message from ${client.username}: ${error.message}`);
      }
    } else {
      const message = decodeWireMessage(raw, chatWireMemory);
      if (message) handleMessage(client, message);
      else console.warn(`[CHAT WS] Invalid binary message from ${client.username}`);
    }
  });
  ws.on("close", () => chatClients.delete(client));
}
