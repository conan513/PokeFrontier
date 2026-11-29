import assert from "node:assert/strict";
import { WebSocket } from "ws";
import { activeParties, rooms } from "./server/state.js";
import { broadcastPartyState, roomFor } from "./server/rooms.js";
import { handleWildlife } from "./server/ws/wildlife.js";

const region = `wild-region-test-${process.pid}`;
const leaderRoom = roomFor(region, 0);
const helperRoom = roomFor(region, 1);
const remoteRegionRoom = roomFor(`${region}-remote`, 0);
const eventRoom = roomFor(region, 0, "wild-test-event");
const messages = new Map();
const partyId = `wild-party-${Date.now()}`;

function addPlayer(room, id, label) {
  const received = [];
  const ws = { readyState: WebSocket.OPEN, send(raw) { received.push(JSON.parse(raw)); } };
  room.set(id, { id, ws, char: { id: label, name: label, user: label } });
  messages.set(id, received);
  return ws;
}

function context(id, ws, currentRegion, room, eventId = "") {
  return { id, ws, currentRegion, room, eventId, char: { id: String(id), name: `Trainer ${id}` }, account: { username: `trainer-${id}` } };
}

const leaderWs = addPlayer(leaderRoom, 1, "leader");
const helperWs = addPlayer(helperRoom, 2, "helper");
const partyMemberWs = addPlayer(remoteRegionRoom, 3, "party-member");
const eventWs = addPlayer(eventRoom, 4, "event-player");
const party = {
  id: partyId,
  leader: 1,
  members: [
    { id: 1, name: "Leader", ws: leaderWs },
    { id: 3, name: "Party member", ws: partyMemberWs },
  ],
};
activeParties.set(partyId, party);

try {
  const leader = context(1, leaderWs, region, leaderRoom);
  const helper = context(2, helperWs, region, helperRoom);
  const remotePartyMember = context(3, partyMemberWs, `${region}-remote`, remoteRegionRoom);
  const eventClient = context(4, eventWs, region, eventRoom, "wild-test-event");

  handleWildlife(leader, { t: "wild", op: "call", national: 25, level: 12, x: 10, z: 20 });
  const spawned = messages.get(1).find((message) => message.t === "wd" && message.add?.length);
  assert(spawned, "wild battle entry should create a shared encounter");
  const wild = spawned.add[0];
  assert.equal(wild.coop, true, "encounters should be marked as joinable co-op battles");
  assert(messages.get(2).some((message) => message.t === "wd" && message.add?.some((entry) => entry.id === wild.id)), "same-region players on another channel should see the wild Pokemon");
  assert(!messages.get(3).some((message) => message.t === "wd" || message.t === "wilds"), "party membership must not leak encounters across regions");
  assert(!messages.get(4).some((message) => message.t === "wd" || message.t === "wilds"), "normal-region encounters must not leak into event rooms");

  handleWildlife(leader, { t: "wild", op: "claim", id: wild.id });
  handleWildlife(helper, { t: "wild", op: "claim", id: wild.id });
  assert(messages.get(2).some((message) => message.t === "wild" && message.op === "claimed" && message.id === wild.id), "a helper should be allowed to join an active encounter");
  assert(messages.get(1).some((message) => message.t === "wilds" && message.list.some((entry) => entry.id === wild.id && entry.coop)), "active encounter ownership should remain synchronized");

  handleWildlife(helper, { t: "wild", op: "pos", id: wild.id, x: 11.25, z: 21.5, hp: 0.62, sh: 1, lk: 4 });
  const updated = messages.get(1).findLast((message) => message.t === "wd" && message.s?.some((move) => move[0] === wild.id));
  assert.deepEqual(updated.s[0].slice(1, 3), [11.25, 21.5], "position should be synchronized to the region");
  assert.equal(updated.s[0][8], 0.62, "HP should be synchronized to the region");
  assert.equal(updated.s[0][9], 4, "combat status bits should be synchronized to the region");

  const lateJoinerRoom = roomFor(region, 2);
  const lateJoinerWs = addPlayer(lateJoinerRoom, 5, "late-joiner");
  const lateJoiner = context(5, lateJoinerWs, region, lateJoinerRoom);
  handleWildlife(lateJoiner, { t: "wild", op: "pull" });
  assert(messages.get(5).some((message) => message.t === "wilds" && message.list.some((entry) => entry.id === wild.id)), "late joiners should receive active encounter snapshots");

  handleWildlife(leader, { t: "wild", op: "end", id: wild.id, why: "fainted", hp: 0 });
  assert(messages.get(2).some((message) => message.t === "wilds" && !message.list.some((entry) => entry.id === wild.id)), "fainted encounters should disappear for every regional player");

  broadcastPartyState(party);
  assert(messages.get(1).some((message) => message.t === "party" && message.op === "state"));
  assert(messages.get(3).some((message) => message.t === "party" && message.op === "state"));
  assert(!messages.get(3).some((message) => message.t === "wd" || message.t === "wilds"), "party state should not synchronize wild Pokemon across regions");

  console.log("Wild encounters are region-wide, co-op claimable, and isolated from other regions and events.");
} finally {
  activeParties.delete(partyId);
  rooms.delete(`${region}:0`);
  rooms.delete(`${region}:1`);
  rooms.delete(`${region}:2`);
  rooms.delete(`${region}:ev:wild-test-event`);
  rooms.delete(`${region}-remote:0`);
}
