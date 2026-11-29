import assert from "node:assert/strict";
import { WebSocket } from "ws";
import { handleWebSocketMessage } from "./server/ws/handlers.js";

const senderMessages = [];
const peerMessages = [];
const senderWs = { readyState: WebSocket.OPEN, send(raw) { senderMessages.push(JSON.parse(raw)); } };
const peerWs = { readyState: WebSocket.OPEN, send(raw) { peerMessages.push(JSON.parse(raw)); } };
const room = new Map([
  ["sender", { id: "sender", ws: senderWs }],
  ["peer", { id: "peer", ws: peerWs }],
]);
const ctx = {
  ws: senderWs,
  char: { name: "Sender" },
  account: { username: "sender" },
  id: "sender",
  charId: "sender-char",
  currentRegion: "world-kanto",
  room,
};

for (const message of [
  { t: "wild", op: "call", national: 25, x: 10, z: 20 },
  { t: "wild", op: "claim", id: "wild-1" },
  { t: "wild", op: "end", id: "wild-1" },
  { t: "wild", op: "pos", id: "wild-1", x: 11, z: 21 },
  { t: "wild", op: "pull" },
  { t: "wild", op: "sync" },
  { t: "wild", op: "swing", id: "wild-1" },
  { t: "wild", op: "trace", species: [25] },
  { t: "wd", add: [{ id: "wild-1", national: 25 }] },
  { t: "wilds", list: [{ id: "wild-1", national: 25 }] },
]) {
  handleWebSocketMessage(ctx, message);
}

assert.deepEqual(senderMessages, [], "sync packets should not receive server responses");
assert.deepEqual(peerMessages, [], "sync packets should not be relayed to other players");
console.log("Wild encounter and combat sync packets are disabled.");
