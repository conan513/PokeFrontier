import assert from "node:assert/strict";
import { WebSocket } from "ws";
import { activeParties } from "./server/state.js";
import { handleBattle } from "./server/ws/battle.js";
import { broadcastPartyState } from "./server/rooms.js";

const received = new Map();
const partyId = `wild-party-disabled-${Date.now()}`;

function addPlayer(id) {
  const messages = [];
  const ws = {
    readyState: WebSocket.OPEN,
    send(packet) { messages.push(JSON.parse(packet)); },
  };
  received.set(id, messages);
  return ws;
}

const leaderWs = addPlayer("leader");
const memberWs = addPlayer("member");
const party = {
  id: partyId,
  leader: "leader",
  members: [
    { id: "leader", name: "Leader", ws: leaderWs },
    { id: "member", name: "Member", ws: memberWs },
  ],
};
activeParties.set(partyId, party);

try {
  for (const message of [
    { op: "sync", list: [{ id: "wild-1", national: 25, x: 10, z: 20 }] },
    { op: "call", national: 25, x: 10, z: 20 },
    { op: "pull" },
  ]) {
    assert.equal(
      handleBattle({ id: "leader", ws: leaderWs, room: new Map(), currentRegion: "world-kanto" }, { t: "wild", ...message }),
      false,
      `party wild ${message.op} packets should no longer be handled`,
    );
  }

  assert.deepEqual(party.wilds, undefined, "party state should not retain shared wild entities");
  assert.equal(received.get("member").length, 0, "wild packets should not be relayed to party members");

  broadcastPartyState(party);
  assert(received.get("leader").some((message) => message.t === "party" && message.op === "state"));
  assert(received.get("member").some((message) => message.t === "party" && message.op === "state"));
  assert(!received.get("member").some((message) => message.t === "wd" || message.t === "wilds"));
} finally {
  activeParties.delete(partyId);
}

console.log("Party wild synchronization is disabled; party membership state remains active.");