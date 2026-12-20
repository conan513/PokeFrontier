import assert from "node:assert/strict";
import { handleGameplay } from "./server/ws/gameplay.js";
import { playerMarks, saveMap, saves } from "./server/state.js";

const charId = `world-item-pickup-test-${process.pid}`;
const saveKey = `${charId}:MAIN`;
const initialSave = { rev: 3, data: { items: { pokeBall: 2 } } };
const packets = [];
const ws = { send: (raw) => packets.push(JSON.parse(raw)) };
const room = new Map([[1, { lastA: [250, 0, 640] }]]);
const ctx = {
  ws,
  charId,
  id: 1,
  room,
  currentRegion: "world-mt-silver",
  char: { id: charId, name: "Pickup Tester" },
  account: { username: charId },
};

assert.equal(saves.has(saveKey), false);
assert.equal(playerMarks.has(charId), false);
saves.set(saveKey, initialSave);
try {
  assert.equal(handleGameplay(ctx, { t: "w", op: "take", id: "pokeball-route46" }), true);
  assert.equal(saves.get(saveKey).data.items.pokeBall, 3);
  assert.equal(packets[0].t, "settled");
  assert.deepEqual(packets[0].delta.items, { pokeBall: 1 });
  assert.deepEqual(packets[1], { t: "marks", add: [["item.mt-silver.pokeball-route46", 0]] });
  assert.deepEqual(packets[2].got, {
    id: "pokeball-route46",
    what: "take",
    items: { pokeBall: 1 },
  });

  packets.length = 0;
  handleGameplay(ctx, { t: "w", op: "take", id: "pokeball-route46" });
  assert.equal(saves.get(saveKey).data.items.pokeBall, 3, "a claimed map item must not be granted twice");
  assert.deepEqual(packets, [
    { t: "marks", add: [["item.mt-silver.pokeball-route46", 0]] },
  ], "a claimed item must resync its marker without reporting a false pickup failure");

  const colonCharId = `${charId}-colon-region`;
  const colonSaveKey = `${colonCharId}:MAIN`;
  saves.set(colonSaveKey, { rev: 1, data: { items: {} } });
  try {
    packets.length = 0;
    handleGameplay({
      ...ctx,
      charId: colonCharId,
      currentRegion: "world:mt-silver",
      ws: { send: (raw) => packets.push(JSON.parse(raw)) },
    }, { t: "w", op: "take", id: "pokeball-route46" });
    assert.equal(saves.get(colonSaveKey).data.items.pokeBall, 1, "colon-form world regions must resolve map items");
    assert.equal(packets[0].t, "settled");
  } finally {
    saves.delete(colonSaveKey);
    playerMarks.delete(colonCharId);
  }

  packets.length = 0;
  handleGameplay(ctx, { t: "w", op: "take", id: "missing-map-item" });
  assert.equal(packets[0].no.why, "off", "an unknown map item must not be reported as already taken");

  const farCharId = `${charId}-far`;
  const farSaveKey = `${farCharId}:MAIN`;
  saves.set(farSaveKey, { rev: 1, data: { items: {} } });
  try {
    handleGameplay({
      ...ctx,
      charId: farCharId,
      room: new Map([[1, { lastA: [0, 0, 0] }]]),
      ws: { send: (raw) => packets.push(JSON.parse(raw)) },
    }, { t: "w", op: "take", id: "pokeball-route46" });
    assert.equal(packets.at(-1).no.why, "far", "pickup requests must be near the map item");
    assert.deepEqual(saves.get(farSaveKey).data.items, {});
  } finally {
    saves.delete(farSaveKey);
    playerMarks.delete(farCharId);
  }
} finally {
  saves.delete(saveKey);
  playerMarks.delete(charId);
  saveMap("saves", saves);
  saveMap("marks", playerMarks);
}

console.log("World item pickup settlement passed.");
