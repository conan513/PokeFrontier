import assert from "node:assert/strict";
import { WebSocket } from "ws";
import { charQuests, formatQuestList, saveMap } from "./server/state.js";
import { handleBattle } from "./server/ws/battle.js";
import { handleGameplay, releasePlayerGymLines } from "./server/ws/gameplay.js";

const suffix = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
const charA = `epic_test_a_${suffix}`;
const charB = `epic_test_b_${suffix}`;
const questId = `epic-test-${suffix}`;
const groupId = `${questId}_intro`;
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
  send(ctxA, "take", { quest: questId, stage: "intro" });
  let stateA = charQuests.get(charA);
  assert.equal(stateA.list.length, 1, "taking an epic should create one saved entry");
  assert.equal(stateA.list[0].epic, true);
  assert.deepEqual(receivedA.at(-1).list[0], [questId, "intro", [], [], 0]);

  send(ctxA, "take", { quest: questId, stage: "intro" });
  assert.equal(charQuests.get(charA).list.length, 1, "taking twice should not duplicate an epic");

  send(ctxA, "choose", { quest: questId, stage: "intro", pick: "left" });
  assert.equal(charQuests.get(charA).list[0].chose.intro, "left");

  send(ctxA, "step", { quest: questId, stage: "intro", next: "step_2", part: "clue-a" });
  assert.equal(receivedA.at(-1).op, "credit", "the first credited step should acknowledge with credit");
  assert.equal(receivedA.at(-1).next, "step_2", "credit should tell the client which stage follows");
  assert.equal(charQuests.get(charA).list[0].stage, "step_2", "the next stage should be persisted");
  assert.equal(charQuests.get(charA).qp, 10);
  send(ctxA, "step", { quest: questId, stage: "intro", next: "step_2", part: "clue-a" });
  assert.equal(receivedA.at(-1).op, "credit", "retries should resend the progression acknowledgement");
  assert.equal(charQuests.get(charA).qp, 10, "replayed steps must not award points twice");

  send(ctxA, "clue", { quest: questId, stage: "step_2", clue: "clue-b" });
  assert.ok(charQuests.get(charA).list[0].parts.includes("clue-b"));
  assert.equal(receivedB.at(-1).op, "part", "epic clue updates should be broadcast to nearby clients");
  send(ctxA, "clue", { quest: questId, stage: "step_2", clue: "clue-b" });
  assert.equal(charQuests.get(charA).list[0].parts.filter(part => part === "clue-b").length, 1, "repeated clues should only count once");

  // Interior room place mismatch (ctx.currentRegion is world-kanto, player.place is room:kanto:21:0)
  room.get("player-a").place = "room:kanto:21:0";
  room.get("player-b").place = "room:kanto:21:0";
  send(ctxA, "clue", { quest: questId, stage: "step_2", clue: "clue-room" });
  assert.equal(receivedA.at(-1).op, "part", "sender inside interior room should receive clue part ack");
  assert.equal(receivedA.at(-1).part, "clue-room");
  assert.equal(receivedB.at(-1).part, "clue-room", "peer in same interior room should receive clue part ack");
  room.get("player-a").place = "world-kanto";
  room.get("player-b").place = "world-kanto";

  send(ctxA, "step", { quest: questId, stage: "step_2", next: null, part: "final-clue" });
  assert.equal(receivedA.at(-1).next, null, "the final credit should mark the epic complete");
  assert.equal(charQuests.get(charA).list[0].stage, null, "completed epics should persist a null stage");
  assert.deepEqual(charQuests.get(charA).list[0].parts, [], "completed stages should clear their clue progress");
  assert.equal(formatQuestList(charQuests.get(charA).list)[0][1], null, "quest state should preserve completed epic stages");

  send(ctxA, "drop", { quest: questId });
  assert.equal(charQuests.get(charA).list.length, 0, "dropping should clear active epic progress");
  assert.equal(receivedA.at(-1).op, "state");

  send(ctxA, "take", { quest: questId, stage: "intro" });
  const restartedEpic = charQuests.get(charA).list[0];
  assert.equal(restartedEpic.stage, "intro", "resetting should allow restarting from the first stage");
  assert.deepEqual(restartedEpic.chose, {}, "resetting should clear previous choices");
  assert.deepEqual(restartedEpic.parts, [], "resetting should clear collected parts");
  assert.deepEqual(restartedEpic.credited, [], "resetting should clear credited progress");

  send(ctxA, "gather", { quest: questId, stage: "intro" });
  assert.ok(receivedB.some(message => message.op === "up" && message.list.includes(`${questId}_intro`)));
  send(ctxB, "join", { g: groupId });
  assert.deepEqual(receivedA.at(-1).who, ["EpicLeader", "EpicMember"]);
  send(ctxA, "start", { g: groupId });
  assert.equal(receivedB.at(-1).on, true, "only the group host's start should begin the stage");
  send(ctxA, "act", { g: groupId, unit: "classroom-board" });
  assert.ok(receivedA.at(-1).done.includes("classroom-board"), "group spot actions should be broadcast as completed");
  send(ctxB, "leave", { g: groupId });
  assert.deepEqual(receivedA.at(-1).who, ["EpicLeader"]);
  send(ctxA, "close", { g: groupId, ok: true });
  assert.ok(receivedB.some(message => message.op === "close" && message.g === groupId));
  assert.equal(receivedA.at(-1).op, "up", "closed groups should disappear from availability");

  // Solo Epic Class match (`First Day`: Begin class -> Round 1..3 -> over: true -> graduation)
  const classQuest = "kanto-first-day";
  room.get("player-a").place = "room:kanto:21:0";
  send(ctxA, "take", { quest: classQuest, stage: "class" });
  charQuests.get(charA).list.find((e) => e.quest === classQuest).stage = "class";
  receivedA.length = 0;

  send(ctxA, "class", { quest: classQuest, stage: "class" });
  const r0 = receivedA.findLast((m) => m.op === "class");
  assert.ok(r0 && r0.c, "class packet must include a non-null session id c");
  assert.equal(r0.round, 0);
  assert.equal(r0.rounds, 3);
  assert.ok(Array.isArray(r0.pairs) && Array.isArray(r0.teacher) && Array.isArray(r0.done) && Array.isArray(r0.names));
  assert.ok(r0.pairs.some(([a, b]) => (a === `@${charA}` && b === "pupil-kenta") || (b === `@${charA}` && a === "pupil-kenta")), "round 1 pairs solo player with pupil-kenta");

  // Quit should NOT advance the class bout
  assert.equal(handleBattle(ctxA, { t: "npc", op: "free", k: "qt:kanto-first-day:pupil-kenta", r: "quit" }), true);
  assert.equal(receivedA.filter((m) => m.op === "class").length, 1, "quitting should not advance class round");

  // Finishing R1 moves to R2 vs pupil-mei
  assert.equal(handleBattle(ctxA, { t: "npc", op: "free", k: "qt:kanto-first-day:pupil-kenta", r: "won" }), true);
  const r1 = receivedA.findLast((m) => m.op === "class");
  assert.equal(r1.c, r0.c);
  assert.equal(r1.round, 1);
  assert.ok(r1.pairs.some(([a, b]) => (a === `@${charA}` && b === "pupil-mei") || (b === `@${charA}` && a === "pupil-mei")), "round 2 pairs solo player with pupil-mei");

  // Finishing R2 (even as lost - Win or lose) moves to R3 vs Ms. Hana (teacher)
  assert.equal(handleBattle(ctxA, { t: "npc", op: "free", k: "qt:kanto-first-day:pupil-mei", r: "lost" }), true);
  const r2 = receivedA.findLast((m) => m.op === "class");
  assert.equal(r2.c, r0.c);
  assert.equal(r2.round, 2);
  assert.ok(r2.teacher.includes(`@${charA}`), "round 3 assigns solo player against teacher");

  // Finishing R3 ends class (over: true) and credits stage -> graduation
  assert.equal(handleBattle(ctxA, { t: "npc", op: "free", k: "qt:kanto-first-day:hana", r: "won" }), true);
  const overPkt = receivedA.findLast((m) => m.op === "class");
  const creditPkt = receivedA.findLast((m) => m.op === "credit");
  assert.equal(overPkt.over, true);
  assert.ok(creditPkt && creditPkt.quest === classQuest && creditPkt.stage === "class" && creditPkt.next === "graduation");
  assert.equal(charQuests.get(charA).list.find((e) => e.quest === classQuest).stage, "graduation");
  room.get("player-a").place = "world-kanto";

  // Gym line queue & challenge flow (`pewter-gym`)
  receivedA.length = 0;
  receivedB.length = 0;
  assert.equal(handleGameplay(ctxA, { t: "gym", op: "join", gym: "pewter-gym" }), true);
  assert.equal(receivedA.at(-1).op, "queue");
  assert.equal(receivedA.at(-1).up, true);
  assert.equal(handleGameplay(ctxA, { t: "gym", op: "start", gym: "pewter-gym", lv: 12 }), true);
  assert.equal(receivedB.at(-1).op, "battle");
  assert.equal(receivedB.at(-1).on, true);
  assert.equal(handleGameplay(ctxB, { t: "gym", op: "join", gym: "pewter-gym" }), true);
  assert.equal(receivedB.at(-1).up, false);
  assert.equal(handleGameplay(ctxA, { t: "gym", op: "done", gym: "pewter-gym", result: "won" }), true);
  assert.ok(receivedB.some((m) => m.t === "gym" && m.op === "battle" && m.on === false && m.result === "won"));
  assert.ok(receivedB.some((m) => m.t === "gym" && m.op === "queue" && m.up === true), "next challenger in gym line should be promoted");
  releasePlayerGymLines("player-b", room);

  console.log("Epic quest server protocol checks passed.");
} finally {
  charQuests.delete(charA);
  charQuests.delete(charB);
  saveMap("char-quests", charQuests);
}