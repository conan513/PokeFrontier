import assert from "node:assert/strict";
import { WebSocket } from "ws";
import { charQuests, saveMap } from "./server/state.js";
import { handleBattle } from "./server/ws/battle.js";

const suffix = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
const charA = `epic_test_a_${suffix}`;
const charB = `epic_test_b_${suffix}`;
const questId = `epic-test-${suffix}`;
const groupId = `${questId}_step_1`;
const receivedA = [];
const receivedB = [];

function fakeSocket(received) {
  return {
    readyState: WebSocket.OPEN,
    send(raw) {
      received.push(JSON.parse(raw));
    },
  };
}

const wsA = fakeSocket(receivedA);
const wsB = fakeSocket(receivedB);
const room = new Map([
  ["player-a", { ws: wsA, place: "world-kanto" }],
  ["player-b", { ws: wsB, place: "world-kanto" }],
]);

function context(id, charId, name, ws) {
  return {
    ws,
    char: { id: charId, name },
    account: { username: name.toLowerCase() },
    id,
    charId,
    channel: "test-channel",
    eventId: null,
    room,
    currentRegion: "world-kanto",
  };
}

const ctxA = context("player-a", charA, "EpicLeader", wsA);
const ctxB = context("player-b", charB, "EpicMember", wsB);

function send(ctx, op, fields = {}) {
  assert.equal(handleBattle(ctx, { t: "quest", op, ...fields }), true);
}

try {
  send(ctxA, "take", { quest: questId, stage: "step_1" });
  let stateA = charQuests.get(charA);
  assert.equal(stateA.list.length, 1, "taking an epic should create one saved entry");
  assert.equal(stateA.list[0].epic, true);
  assert.deepEqual(receivedA.at(-1).list[0], [questId, "step_1", [], [], 0]);

  send(ctxA, "take", { quest: questId, stage: "step_1" });
  assert.equal(charQuests.get(charA).list.length, 1, "taking twice should not duplicate an epic");

  send(ctxA, "choose", { quest: questId, stage: "step_1", pick: "left" });
  assert.equal(charQuests.get(charA).list[0].chose.step_1, "left");

  send(ctxA, "step", { quest: questId, stage: "step_2", part: "clue-a" });
  assert.equal(receivedA.at(-1).op, "credit", "the first credited step should acknowledge with credit");
  assert.equal(charQuests.get(charA).qp, 10);
  send(ctxA, "step", { quest: questId, stage: "step_2", part: "clue-a" });
  assert.equal(charQuests.get(charA).qp, 10, "replayed steps must not award points twice");

  send(ctxA, "part", { quest: questId, stage: "step_2", part: "clue-b" });
  assert.ok(charQuests.get(charA).list[0].parts.includes("clue-b"));
  assert.equal(receivedB.at(-1).op, "part", "epic clue updates should be broadcast to nearby clients");

  send(ctxA, "drop", { quest: questId });
  assert.equal(charQuests.get(charA).list.length, 0, "dropping should clear active epic progress");
  assert.equal(receivedA.at(-1).op, "state");

  send(ctxA, "take", { quest: questId, stage: "step_1" });
  const restartedEpic = charQuests.get(charA).list[0];
  assert.equal(restartedEpic.stage, "step_1", "resetting should allow restarting from the first stage");
  assert.deepEqual(restartedEpic.chose, {}, "resetting should clear previous choices");
  assert.deepEqual(restartedEpic.parts, [], "resetting should clear collected parts");
  assert.deepEqual(restartedEpic.credited, [], "resetting should clear credited progress");

  send(ctxA, "gather", { quest: questId, stage: "step_1" });
  assert.ok(receivedB.some(message => message.op === "up" && message.list.includes(groupId)));
  send(ctxB, "join", { g: groupId });
  assert.deepEqual(receivedA.at(-1).who, ["EpicLeader", "EpicMember"]);
  send(ctxA, "start", { g: groupId });
  assert.equal(receivedB.at(-1).on, true, "only the group host's start should begin the stage");
  send(ctxB, "leave", { g: groupId });
  assert.deepEqual(receivedA.at(-1).who, ["EpicLeader"]);
  send(ctxA, "close", { g: groupId, ok: true });
  assert.ok(receivedB.some(message => message.op === "close" && message.g === groupId));
  assert.equal(receivedA.at(-1).op, "up", "closed groups should disappear from availability");

  console.log("Epic quest server protocol checks passed.");
} finally {
  charQuests.delete(charA);
  charQuests.delete(charB);
  saveMap("char-quests", charQuests);
}