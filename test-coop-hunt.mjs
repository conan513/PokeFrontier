/**
 * Integration test for the Co-op Party Alpha Hunt system.
 * Tests:
 *   - Two players in a party can start a hunt
 *   - Both receive the hunt:start broadcast
 *   - Each hit reduces shared HP and both see the update
 *   - On defeat both receive loot notification AND items are written to their saves
 *   - Cancel op cleans up the hunt
 *   - Non-party member cannot hit
 */
import assert from "node:assert/strict";
import { WebSocket } from "ws";
import { saves, activeParties, saveMap, rooms } from "./server/state.js";
import { handleGameplay as handleMessage } from "./server/ws/gameplay.js";

// ── Helpers ───────────────────────────────────────────────────────────────────

const TEST_REGION = `coop-hunt-test-${process.pid}`;

function makeWs() {
  const msgs = [];
  return {
    ws: { readyState: WebSocket.OPEN, send: (raw) => msgs.push(JSON.parse(raw)) },
    msgs,
    last: () => msgs[msgs.length - 1],
    find: (pred) => msgs.find(pred),
    findAll: (pred) => msgs.filter(pred),
  };
}

function makeCtx(id, charId, name, ws, partyId) {
  return {
    ws: ws.ws,
    char: { id: charId, name },
    account: { username: name.toLowerCase() },
    id,
    charId,
    currentRegion: TEST_REGION,
    room: rooms.get(TEST_REGION) ?? new Map(),
    channel: 0,
    eventId: "",
  };
}

// ── Setup: two players in a party ────────────────────────────────────────────

const ws1 = makeWs();
const ws2 = makeWs();
const ws3 = makeWs(); // outsider — no party

const charId1 = "coop-char-1";
const charId2 = "coop-char-2";
const charId3 = "coop-char-3";

// Create a shared room so sendToAlphaMembers can find them
const room = new Map();
room.set(1, { id: 1, charId: charId1, ws: ws1.ws });
room.set(2, { id: 2, charId: charId2, ws: ws2.ws });
room.set(3, { id: 3, charId: charId3, ws: ws3.ws });
rooms.set(TEST_REGION, room);

// Create party with two members
const partyId = "pty-coop-test";
activeParties.set(partyId, {
  id: partyId,
  leader: 1,
  region: TEST_REGION,
  members: [
    { id: 1, charId: charId1, name: "Alice", user: "alice", place: TEST_REGION, ws: ws1.ws },
    { id: 2, charId: charId2, name: "Bob", user: "bob", place: TEST_REGION, ws: ws2.ws },
  ],
});

// Seed save files for both members (empty bag)
saves.set(`${charId1}:MAIN`, { data: { items: {} }, rev: 1, savedAt: Date.now() });
saves.set(`${charId2}:MAIN`, { data: { items: {} }, rev: 1, savedAt: Date.now() });

const ctx1 = makeCtx(1, charId1, "Alice", ws1, partyId);
const ctx2 = makeCtx(2, charId2, "Bob", ws2, partyId);
const ctx3 = makeCtx(3, charId3, "Carol", ws3, null);

// ── Test 1: outsider cannot start (no party) ──────────────────────────────────
ws3.msgs.length = 0;
await handleMessage(ctx3, { t: "coop", op: "start", national: 25, name: "Pikachu" });
const errMsg = ws3.find((m) => m.t === "coop" && m.op === "err");
assert.ok(errMsg, "outsider should receive error when starting without a party");

// ── Test 2: party member starts a hunt ───────────────────────────────────────
ws1.msgs.length = 0;
ws2.msgs.length = 0;
await handleMessage(ctx1, { t: "coop", op: "start", national: 25, name: "Pikachu" });

const hunt1 = ws1.find((m) => m.t === "coop" && m.op === "hunt");
const hunt2 = ws2.find((m) => m.t === "coop" && m.op === "hunt");
assert.ok(hunt1, "leader (Alice) should receive hunt:start");
assert.ok(hunt2, "member (Bob) should receive hunt:start");
assert.equal(hunt1.name, "Pikachu", "hunt name should match");
assert.equal(hunt1.national, 25, "hunt national should match");
assert.ok(hunt1.hp > 0, "hunt HP should be positive");
assert.equal(hunt1.maxHp, 150, "2-member party alpha HP should be 150 (100 + 1*50)");
assert.equal(hunt1.id, hunt2.id, "both players should see the same hunt ID");

const huntId = hunt1.id;

// ── Test 3: outsider cannot hit ──────────────────────────────────────────────
ws3.msgs.length = 0;
await handleMessage(ctx3, { t: "coop", op: "hit", id: huntId, dmg: 10 });
// Should silently ignore (not broadcast to others)
assert.equal(ws1.findAll((m) => m.t === "coop" && m.op === "hp" && m.id === huntId).length, 0,
  "outsider hit should not broadcast HP update to party");

// ── Test 4: member hits — both see HP update ──────────────────────────────────
ws1.msgs.length = 0;
ws2.msgs.length = 0;
await handleMessage(ctx1, { t: "coop", op: "hit", id: huntId, dmg: 10 });

const hp1 = ws1.find((m) => m.t === "coop" && m.op === "hp");
const hp2 = ws2.find((m) => m.t === "coop" && m.op === "hp");
assert.ok(hp1, "Alice should receive HP update");
assert.ok(hp2, "Bob should receive HP update");
assert.equal(hp1.hp, 140, "HP should drop by 10 (150-10=140)");
assert.equal(hp1.by, "Alice", "attacker name should be relayed");

// ── Test 5: damage cap (max 30% of maxHp per hit) ────────────────────────────
ws1.msgs.length = 0;
ws2.msgs.length = 0;
await handleMessage(ctx2, { t: "coop", op: "hit", id: huntId, dmg: 9999 });
const hpCapped = ws1.find((m) => m.t === "coop" && m.op === "hp");
assert.ok(hpCapped.dmg <= Math.ceil(150 * 0.3), "damage should be capped at 30% of maxHp");

// ── Test 6: defeat — loot given and items written to save ─────────────────────
// Hit until dead (remaining HP after 2 hits is 140-45=95, then hits of 45 each)
ws1.msgs.length = 0;
ws2.msgs.length = 0;
// Keep hitting until defeated
let attempts = 0;
while (true) {
  ws1.msgs.length = 0;
  ws2.msgs.length = 0;
  await handleMessage(ctx1, { t: "coop", op: "hit", id: huntId, dmg: 9999 });
  const loot1 = ws1.find((m) => m.t === "coop" && m.op === "loot");
  if (loot1) {
    // Check both got the loot notification
    const loot2 = ws2.find((m) => m.t === "coop" && m.op === "loot");
    assert.ok(loot2, "Bob should also receive loot notification");
    assert.equal(loot1.national, 25, "loot notification should include national");
    assert.ok(loot1.items && Object.keys(loot1.items).length > 0, "loot should have items");

    // Check both received 'settled' with items
    const settled1 = ws1.find((m) => m.t === "settled");
    const settled2 = ws2.find((m) => m.t === "settled");
    assert.ok(settled1, "Alice should receive settled delta");
    assert.ok(settled2, "Bob should receive settled delta");
    assert.deepEqual(settled1.delta.items, loot1.items, "settled delta should match loot items");

    // Check items are actually in save files
    const save1 = saves.get(`${charId1}:MAIN`);
    const save2 = saves.get(`${charId2}:MAIN`);
    for (const [item, qty] of Object.entries(loot1.items)) {
      assert.equal(save1.data.items[item], qty, `Alice's save should have ${qty}x ${item}`);
      assert.equal(save2.data.items[item], qty, `Bob's save should have ${qty}x ${item}`);
    }
    break;
  }
  if (++attempts > 20) throw new Error("Hunt never ended after 20 hits");
}

// ── Test 7: cancel removes the hunt ──────────────────────────────────────────
// Start a fresh hunt to test cancel
ws1.msgs.length = 0;
ws2.msgs.length = 0;
await handleMessage(ctx1, { t: "coop", op: "start", national: 1, name: "Bulbasaur" });
const hunt2Start = ws1.find((m) => m.t === "coop" && m.op === "hunt");
assert.ok(hunt2Start, "second hunt should start");
const hunt2Id = hunt2Start.id;

ws1.msgs.length = 0;
ws2.msgs.length = 0;
await handleMessage(ctx1, { t: "coop", op: "cancel", id: hunt2Id });
const cancel1 = ws1.find((m) => m.t === "coop" && m.op === "cancel");
const cancel2 = ws2.find((m) => m.t === "coop" && m.op === "cancel");
assert.ok(cancel1, "Alice should receive cancel notification");
assert.ok(cancel2, "Bob should receive cancel notification");

// ── Test 8: list op shows active hunts ───────────────────────────────────────
ws1.msgs.length = 0;
await handleMessage(ctx1, { t: "coop", op: "start", national: 6, name: "Charizard" });
ws1.msgs.length = 0;
await handleMessage(ctx1, { t: "coop", op: "list" });
const listMsg = ws1.find((m) => m.t === "coop" && m.op === "list");
assert.ok(listMsg, "list response should arrive");
assert.ok(Array.isArray(listMsg.hunts), "hunts should be an array");
assert.equal(listMsg.hunts.length, 1, "should list one active hunt");
assert.equal(listMsg.hunts[0].name, "Charizard");

// ── Cleanup ───────────────────────────────────────────────────────────────────
activeParties.delete(partyId);
saves.delete(`${charId1}:MAIN`);
saves.delete(`${charId2}:MAIN`);
rooms.delete(TEST_REGION);

console.log("Co-op party alpha hunt system passed.");
process.exit(0);
