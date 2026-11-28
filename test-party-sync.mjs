import assert from "node:assert/strict";
import { WebSocket } from "ws";
import { sendPartySync, startPartySync, stopPartySync } from "./server/ws/party-sync.js";

const messages = [];
const room = new Map([
  [2, {
    char: { user: "same-account" },
    party: [[25, 12], [133, 18]],
  }],
]);
const ctx = {
  id: 1,
  char: { user: "same-account" },
  room,
  ws: { readyState: WebSocket.OPEN, send: (raw) => messages.push(JSON.parse(raw)) },
};

sendPartySync(ctx);
assert.deepEqual(messages[0], {
  t: "partySync",
  data: [
    { id: 2, national: 25, level: 12, shiny: 0, tier: 0, size: 1 },
    { id: 2, national: 133, level: 18, shiny: 0, tier: 0, size: 1 },
  ],
}, "party sync should preserve every same-account party member");

assert.equal(startPartySync(ctx, 10), true, "the first call should start the periodic sync");
const interval = ctx.partySyncInterval;
assert.equal(startPartySync(ctx, 10), false, "repeated calls should reuse the existing interval");
assert.equal(ctx.partySyncInterval, interval, "the connection should retain one timer");

await new Promise((resolve) => setTimeout(resolve, 25));
stopPartySync(ctx);
assert.equal(ctx.partySyncInterval, null, "closing a connection should clear its timer");
assert(messages.length >= 2, "the periodic timer should refresh party data");

console.log("Party sync sends current data with one connection-scoped timer.");