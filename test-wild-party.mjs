import assert from "node:assert/strict";
import fs from "node:fs";
import { WebSocket } from "ws";
import { applyModPatches } from "./build-mod-overlays.mjs";
import { activeParties } from "./server/state.js";
import { handleBattle } from "./server/ws/battle.js";
import { broadcastPartyState } from "./server/rooms.js";

const legacyMod = JSON.parse(fs.readFileSync("./mods/legacy-client-features/mod.json", "utf8"));
const ballOutPatches = legacyMod.patches.filter((patch) => patch.asset === "game.js" && patch.find.startsWith("ballOut(e,t)"));
const receiveBallOutPatch = legacyMod.patches.filter((patch) => patch.asset === "game.js" && patch.find.startsWith("if(e.op===`claimed`"));
const patchedClient = applyModPatches(fs.readFileSync("./assets/game.js", "utf8"), [...ballOutPatches, ...receiveBallOutPatch], "legacy-client-features", "game.js");
assert.equal(ballOutPatches.length, 1, "legacy client mod should add one failed-capture report hook");
assert.equal(receiveBallOutPatch.length, 1, "legacy client mod should handle the relayed failed-capture event");
assert(patchedClient.includes("op:`ballout`"), "the client patch should report and handle failed captures");

const received = new Map();
const ownerRoom = new Map();
const memberRoom = new Map();
const partyId = `wild-party-${Date.now()}`;

function addPlayer(id, room) {
  const messages = [];
  const ws = {
    readyState: WebSocket.OPEN,
    send(packet) { messages.push(JSON.parse(packet)); },
  };
  received.set(id, messages);
  room.set(id, { id, ws });
  return ws;
}

const ownerWs = addPlayer("owner", ownerRoom);
const partyWs = addPlayer("party-mate", memberRoom);
const strangerWs = addPlayer("stranger", ownerRoom);
const party = {
  id: partyId,
  leader: "owner",
  wilds: new Map(),
  wildsRegion: "world-kanto",
  members: [
    { id: "owner", place: "world-kanto", ws: ownerWs },
    { id: "party-mate", place: "world-kanto", ws: partyWs },
  ],
};
activeParties.set(partyId, party);

function send(id, ws, message) {
  const room = id === "party-mate" ? memberRoom : ownerRoom;
  handleBattle({ id, ws, room, char: {}, account: {}, charId: id, currentRegion: "world-kanto" }, { t: "wild", ...message });
}

try {
  send("owner", ownerWs, { op: "call", national: 25, x: 10, z: 20 });
  const spawned = received.get("owner").find((message) => message.t === "wd" && message.add?.length);
  const wildId = spawned?.add[0]?.id;
  assert(wildId, "spawn should create a shared wild id");
  assert.equal(received.get("party-mate").at(-1).add[0].id, wildId, "party mate should receive the same wild spawn");
  assert.equal(received.get("stranger").length, 0, "wild spawn should stay within the party");

  send("owner", ownerWs, { op: "claim", id: wildId });
  assert.equal(activeParties.get(partyId).wilds.get(wildId).by, "owner", "the first claimant should become the encounter authority");
  send("party-mate", partyWs, { op: "claim", id: wildId });
  assert(received.get("party-mate").some((message) => message.t === "wild" && message.op === "busy" && message.id === wildId && message.by === "owner"), "a competing claimant should be told who owns the encounter");
  assert.equal(received.get("party-mate").at(-2).add?.[0]?.by, "owner", "the competing client should receive the canonical owner state");

  send("stranger", strangerWs, { op: "claim", id: wildId });
  assert.equal(received.get("stranger").length, 0, "non-party player should not receive party encounter packets");

  send("party-mate", partyWs, { op: "pos", id: wildId, x: 11, z: 21, hp: 0.75 });
  assert.equal(activeParties.get(partyId).wilds.get(wildId).x, 10, "non-owner position updates must not overwrite the encounter");
  assert.equal(activeParties.get(partyId).wilds.get(wildId).hp, 1, "non-owner HP updates must not overwrite the encounter");

  send("owner", ownerWs, { op: "pos", id: wildId, x: 11, z: 21, hp: 0.75, facing: 1.5 });
  const syncedPosition = received.get("party-mate").findLast((message) => message.t === "wd" && message.s?.[0]?.[0] === wildId);
  assert(syncedPosition, "party mate in another channel should receive wild position updates");
  assert.deepEqual(syncedPosition.s[0].slice(1, 3), [11, 21], "party mate should receive the owner's canonical position");
  assert.equal(syncedPosition.s[0][8], 0.75, "party mate should receive the owner's canonical HP");

  const swingsBeforeMember = received.get("owner").filter((message) => message.t === "wd" && message.sw?.[0]?.[0] === wildId).length;
  send("party-mate", partyWs, { op: "swing", id: wildId, move: 3, x: 11, z: 21, f: 1.5 });
  assert.equal(received.get("owner").filter((message) => message.t === "wd" && message.sw?.[0]?.[0] === wildId).length, swingsBeforeMember, "non-owner attacks must not be relayed");
  send("owner", ownerWs, { op: "swing", id: wildId, move: 3, x: 11, z: 21, f: 1.5 });
  assert(received.get("party-mate").some((message) => message.t === "wd" && message.sw?.[0]?.[0] === wildId), "party mate should see the owner's attack effect");

  const hitsBeforeMember = received.get("owner").filter((message) => message.t === "wd" && message.hit?.[0]?.[0] === wildId).length;
  send("party-mate", partyWs, { op: "hit", id: wildId, move: 3, hp: 0.1 });
  assert.equal(received.get("owner").filter((message) => message.t === "wd" && message.hit?.[0]?.[0] === wildId).length, hitsBeforeMember, "non-owner hit updates must not be relayed");
  send("owner", ownerWs, { op: "hit", id: wildId, move: 3, hp: 0.5 });
  assert.equal(activeParties.get(partyId).wilds.get(wildId).hp, 0.5, "owner hit updates should become canonical");
  assert(received.get("party-mate").some((message) => message.t === "wd" && message.hit?.[0]?.[0] === wildId), "party mate should see the owner's hit effect");

  const swingsBeforeStranger = received.get("owner").filter((message) => message.t === "wd" && message.sw?.[0]?.[0] === wildId).length;
  send("stranger", strangerWs, { op: "swing", id: wildId, move: 4 });
  const swingsAfterStranger = received.get("owner").filter((message) => message.t === "wd" && message.sw?.[0]?.[0] === wildId).length;
  assert.equal(swingsAfterStranger, swingsBeforeStranger, "non-party player should not relay an encounter attack");

  send("party-mate", partyWs, { op: "end", id: wildId, why: "released" });
  assert(activeParties.get(partyId).wilds.has(wildId), "party member release should not remove the shared wild");
  assert.equal(activeParties.get(partyId).wilds.get(wildId).by, "owner", "party member release should keep the original claimer");
  send("owner", ownerWs, { op: "end", id: wildId, why: "released" });
  assert.equal(activeParties.get(partyId).wilds.get(wildId).by, undefined, "the encounter owner should be able to release the wild");

  const member = party.members.find((entry) => entry.id === "party-mate");
  member.place = "world-johto";
  const previousOutCount = received.get("party-mate").filter((message) => message.t === "wd" && message.out?.includes(wildId)).length;
  broadcastPartyState(party);
  assert.equal(
    received.get("party-mate").filter((message) => message.t === "wd" && message.out?.includes(wildId)).length,
    previousOutCount + 1,
    "members leaving the wild region should clear stale party wilds",
  );
  member.place = "world-kanto";
  broadcastPartyState(party);

  send("owner", ownerWs, { op: "call", national: 133, x: 24, z: 46 });
  const captureWild = received.get("owner").findLast((message) => message.t === "wd" && message.add?.some((wild) => wild.national === 133)).add[0];
  send("party-mate", partyWs, { op: "claim", id: captureWild.id });
  const ballCount = received.get("owner").filter((message) => message.t === "wild" && message.op === "ball" && message.id === captureWild.id).length;
  send("party-mate", partyWs, { op: "ball", id: captureWild.id });
  assert.equal(
    received.get("owner").filter((message) => message.t === "wild" && message.op === "ball" && message.id === captureWild.id).length,
    ballCount + 1,
    "the leader in another channel should receive the party member's capture event",
  );
  const ballOutCount = received.get("owner").filter((message) => message.t === "wild" && message.op === "ballout" && message.id === captureWild.id).length;
  send("party-mate", partyWs, { op: "ballout", id: captureWild.id });
  assert.equal(
    received.get("owner").filter((message) => message.t === "wild" && message.op === "ballout" && message.id === captureWild.id).length,
    ballOutCount + 1,
    "a failed capture should notify party members in other channels to release their local ball state",
  );
  assert(party.wilds.has(captureWild.id), "a failed capture should keep the wild in canonical party state");
  send("party-mate", partyWs, { op: "end", id: captureWild.id, why: "caught" });
  assert(!party.wilds.has(captureWild.id), "capturing should remove the wild from canonical party state");
  assert(
    received.get("owner").some((message) => message.t === "wd" && message.out?.includes(captureWild.id)),
    "successful capture by a party member should remove the wild for the leader",
  );

  send("owner", ownerWs, { op: "call", national: 25, x: 30, z: 52 });
  const faintWild = received.get("owner").findLast((message) => message.t === "wd" && message.add?.some((wild) => wild.national === 25)).add[0];
  send("party-mate", partyWs, { op: "claim", id: faintWild.id });
  send("party-mate", partyWs, { op: "hit", id: faintWild.id, hp: 0 });
  assert(!party.wilds.has(faintWild.id), "KO should remove the wild from canonical party state");
  assert(
    received.get("owner").some((message) => message.t === "wd" && message.out?.includes(faintWild.id)),
    "KO by a party member should remove the wild for the leader",
  );
} finally {
  activeParties.delete(partyId);
}

console.log("Party wild synchronization and encounter access passed.");