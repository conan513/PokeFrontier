import WebSocket from "ws";
import assert from "node:assert";

const HOST = "127.0.0.1";
const PORT = 8082;
const BASE_URL = `http://${HOST}:${PORT}`;
const WS_URL = `ws://${HOST}:${PORT}`;

async function run() {
  console.log("=== Testing Loot & Reward Systems ===");

  // 1. Test Plaza & Mystery Gift endpoint
  console.log("1. Testing /api/plaza and Wonder Cards...");
  const plazaRes = await fetch(`${BASE_URL}/api/plaza`);
  assert.strictEqual(plazaRes.status, 200);
  const plazaData = await plazaRes.json();
  assert.strictEqual(plazaData.ok, true);
  assert.ok(Array.isArray(plazaData.gifts), "plazaData should have gifts array");
  assert.ok(plazaData.gifts.length > 0, "should have at least 1 Wonder Card");
  console.log("   -> Wonder Card found:", plazaData.gifts[0].title);

  // 2. Test Mystery Gift Claim
  const giftRes = await fetch(`${BASE_URL}/api/plaza/gift`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ id: plazaData.gifts[0].id }),
  });
  assert.strictEqual(giftRes.status, 200);
  const giftData = await giftRes.json();
  assert.strictEqual(giftData.ok, true);
  console.log("   -> Claimed gift successfully:", giftData.title);

  // 3. Authenticate two test users
  async function authUser(name) {
    const regRes = await fetch(`${BASE_URL}/api/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: name, password: "password123" }),
    });
    const regData = await regRes.json();
    assert.strictEqual(regRes.status, 200);

    const charRes = await fetch(`${BASE_URL}/api/characters`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${regData.token}`,
      },
      body: JSON.stringify({ name: `${name}Char`, starter: "Charmander" }),
    });
    const charData = await charRes.json();
    assert.strictEqual(charRes.status, 200);

    return { token: regData.token, char: charData };
  }

  const u1Name = `lootu1_${Date.now()}`;
  const u2Name = `lootu2_${Date.now()}`;
  const user1 = await authUser(u1Name);
  const user2 = await authUser(u2Name);

  function connectWs(user, msgs) {
    return new Promise((resolve, reject) => {
      const ws = new WebSocket(
        `${WS_URL}/ws?region=world-kanto&n=0&c=${user.char.id}`,
        ["pmp", `key.${user.token}`]
      );
      ws.on("message", (raw) => { try { msgs.push(JSON.parse(raw.toString())); } catch { } });
      ws.on("open", () => resolve(ws));
      ws.on("error", reject);
    });
  }

  const msgs1 = [];
  const msgs2 = [];
  const ws1 = await connectWs(user1, msgs1);
  const ws2 = await connectWs(user2, msgs2);

  await new Promise(r => setTimeout(r, 400));

  // 4. Verify initial piles list received
  const initPiles = msgs1.find(m => m.t === "piles");
  assert.ok(initPiles, "Client 1 should receive initial piles packet");
  console.log("2. Initial overworld piles synced, place:", initPiles.place);

  // 5. Test loot drop (blacked out)
  console.log("3. Testing loot drop on blackout...");
  ws1.send(JSON.stringify({
    t: "loot",
    op: "drop",
    rev: 1,
    by: user1.char.id,
    x: 10.5,
    z: 20.5,
    money: 200,
    items: { potion: 2 }
  }));

  await new Promise(r => setTimeout(r, 300));
  const dropSettled = msgs1.find(m => m.t === "settled" && m.why === "blacked out");
  assert.ok(dropSettled, "Client 1 should receive settled for blackout drop");
  assert.ok(dropSettled.id, "Settled message must contain a valid id");
  assert.strictEqual(dropSettled.delta.money, -200);
  console.log("   -> Blackout drop settled successfully with id:", dropSettled.id);

  const pileBroadcast = msgs2.reverse().find(m => m.t === "piles" && m.list && m.list.length > 0);
  assert.ok(pileBroadcast, "Client 2 should receive updated piles broadcast");
  const createdPile = pileBroadcast.list.find(p => p.by === user1.char.id);
  assert.ok(createdPile, "Dropped pile should be present in piles list");
  console.log("   -> Dropped bag visible to others, id:", createdPile.id);

  // 6. Test exclusive ownership (Client 2 tries to claim Client 1's bag during priority window)
  console.log("4. Testing loot claim refusal during exclusive ownership window...");
  ws2.send(JSON.stringify({
    t: "loot",
    op: "claim",
    id: createdPile.id,
    rev: 1
  }));

  await new Promise(r => setTimeout(r, 300));
  const claimRefused = msgs2.reverse().find(m => m.t === "refused" && m.why && m.why.startsWith("loot"));
  assert.ok(claimRefused, "Client 2 should be refused with loot not yours");
  console.log("   -> Client 2 claim correctly refused:", claimRefused.why, "-", claimRefused.text);

  // 7. Test owner claiming their own bag
  console.log("5. Testing owner claiming their own dropped bag...");
  ws1.send(JSON.stringify({
    t: "loot",
    op: "claim",
    id: createdPile.id,
    rev: 2
  }));

  await new Promise(r => setTimeout(r, 300));
  const claimSettled = msgs1.reverse().find(m => m.t === "settled" && m.why && m.why.startsWith("loot from"));
  assert.ok(claimSettled, "Client 1 should receive settled for loot claim");
  assert.ok(claimSettled.id, "Claim settled must contain a valid id");
  assert.strictEqual(claimSettled.delta.money, 200);
  console.log("   -> Owner claim settled successfully:", claimSettled.delta);

  ws1.close();
  ws2.close();
  console.log("All Loot & Reward systems verified and functioning perfectly!");
}

run().catch((err) => {
  console.error("Test failed:", err);
  process.exit(1);
});
